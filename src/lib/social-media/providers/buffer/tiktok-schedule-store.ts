import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { readContentLaneMetadata } from "@/lib/social-media/orchestration/content-lanes";
import { contentHash } from "@/lib/tokmetric/security";
import { bufferScheduleFingerprint, type BufferTikTokScheduleStore } from "./tiktok-scheduling";

export const BUFFER_TIKTOK_APPROVAL_ACTION = "schedule_buffer_tiktok";

const intentSchema = z.object({
  workspaceId: z.string().min(1),
  organizationId: z.string().min(1),
  channelId: z.string().min(1),
  serviceId: z.string().min(1),
  mediaAssetId: z.string().min(1),
  authorizationId: z.string().trim().min(1).max(256),
  assetSha256: z.string().regex(/^[a-f0-9]{64}$/),
  bufferAssetId: z.string().min(1),
  dueAt: z.string().datetime({ precision: 3 }),
  consentToSchedule: z.literal(true),
  rightsConfirmed: z.literal(true),
}).strict();

type Options = {
  // Supply the verified database and reconciled server session, never a browser-selected Prisma client/actor.
  database: PrismaClient;
  actor: { userId: string; sessionVersion: number };
  workspaceId: string;
  enabled: () => boolean;
  // Must query a trusted upload receipt in the same transaction; no provider I/O or raw user metadata.
  verifyAssetReceipt: (tx: Prisma.TransactionClient, evidence: z.infer<typeof intentSchema>) => Promise<boolean>;
  now?: () => number;
};

const transaction = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable } as const;
const keyFor = (approvalId: string) => `buffer-schedule:${approvalId}`;
const validHash = (hash: string) => /^[a-f0-9]{64}$/.test(hash);

export function createBufferTikTokScheduleStore(options: Options): BufferTikTokScheduleStore {
  const { database, actor, workspaceId } = options;
  const now = options.now ?? Date.now;
  return {
    async reserveApprovedSchedule({ workspaceId: requestWorkspace, approvalId, fingerprint, request, target }) {
      if (!options.enabled() || requestWorkspace !== workspaceId || target.workspaceId !== workspaceId ||
          request.workspaceId !== workspaceId || request.approvalId !== approvalId || bufferScheduleFingerprint(request, target) !== fingerprint) return "denied";
      const key = keyFor(approvalId);
      try {
        return await database.$transaction(async tx => {
          const user = await tx.user.findUnique({
            where: { id: actor.userId },
            select: { isActive: true, status: true, sessionVersion: true },
          });
          if (!user?.isActive || user.status !== "active" || user.sessionVersion !== actor.sessionVersion) return "denied";
          const membership = await tx.workspaceMember.findFirst({
            where: {
              workspaceId, userId: actor.userId, status: "active",
              workspace: { globalEmergencyLock: false, publishingDisabled: false, organization: { status: "active" } },
              role: { OR: [{ workspaceId }, { workspaceId: null }], permissions: { some: { action: "publish", scope: { in: ["content", "*"] } } } },
            },
            select: { id: true },
          });
          if (!membership) return "denied";
          const time = now();
          if (!options.enabled() || Date.parse(request.dueAt) <= time + 60_000) return "denied";
          const approval = await tx.approvalRequest.findFirst({
            where: {
              id: approvalId, workspaceId, action: BUFFER_TIKTOK_APPROVAL_ACTION,
              requestedById: actor.userId, contentVersionId: request.contentVersionId, state: "APPROVED",
              OR: [{ expiresAt: null }, { expiresAt: { gt: new Date(time) } }],
            },
            include: {
              decisions: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 2 },
              contentVersion: { include: { content: true, reviews: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 2 } } },
            },
          });
          const version = approval?.contentVersion;
          const decision = approval?.decisions[0];
          const review = version?.reviews[0];
          if (!approval || !version || version.content.workspaceId !== workspaceId ||
              approval.contentId !== version.contentId || version.content.currentVersionId !== version.id ||
              version.content.state !== "APPROVED" || version.objectHash !== approval.objectHash ||
              !decision?.actorId || decision.actorId === actor.userId || decision.decision !== "approve" ||
              decision.objectHash !== version.objectHash ||
              approval.decisions[1]?.createdAt.getTime() === decision.createdAt.getTime() ||
              !review || review.workspaceId !== workspaceId || review.contentId !== version.contentId ||
              review.contentVersionId !== version.id || review.result !== "PASS" ||
              version.reviews[1]?.createdAt.getTime() === review.createdAt.getTime()) return "denied";

          const approver = await tx.workspaceMember.findFirst({
            where: {
              workspaceId, userId: decision.actorId, status: "active",
              user: { isActive: true, status: "active" },
              role: { OR: [{ workspaceId }, { workspaceId: null }], permissions: { some: { action: "decide", scope: { in: ["approvals", "*"] } } } },
            },
            select: { id: true },
          });
          if (!approver) return "denied";
          const { script, caption, hashtags, settings, mediaAssetIds } = version;
          const lane = readContentLaneMetadata(settings);
          if (!lane.metadataValid || lane.lane !== "STANDARD_GOVERNED") return "denied";
          if (request.caption !== (caption ?? "") ||
              contentHash({ script, caption, hashtags, settings, mediaAssetIds }) !== version.objectHash) return "denied";
          const parsed = z.object({ bufferTikTok: intentSchema }).safeParse(settings);
          if (!parsed.success) return "denied";
          const intent = parsed.data.bufferTikTok;
          if (intent.workspaceId !== workspaceId || intent.organizationId !== target.organizationId ||
              intent.channelId !== target.channelId || intent.serviceId !== target.serviceId ||
              intent.bufferAssetId !== request.bufferAssetId || intent.assetSha256 !== request.assetSha256 ||
              intent.dueAt !== request.dueAt || mediaAssetIds.length !== 1 || mediaAssetIds[0] !== intent.mediaAssetId) return "denied";
          const asset = await tx.mediaAsset.findFirst({
            where: { id: intent.mediaAssetId, workspaceId, checksum: intent.assetSha256,
              mimeType: { in: ["video/mp4", "video/quicktime", "video/webm"] } },
            select: { id: true },
          });
          if (!asset || !await options.verifyAssetReceipt(tx, intent)) return "denied";
          await tx.publishJob.create({
            data: {
              workspaceId, contentId: version.contentId, contentVersionId: version.id,
              requestedById: actor.userId, idempotencyKey: key, objectHash: version.objectHash,
              scheduledFor: new Date(intent.dueAt),
              // Never enqueue this on the existing direct provider worker.
              internalState: "RUNNING", externalState: "UNKNOWN",
              attempts: { create: { attempt: 1, state: "RUNNING",
                safeMetadata: { event: "buffer_tiktok_claimed", fingerprint } } },
            },
          });
          return "reserved";
        }, transaction);
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") return "denied";
        const existing = await database.publishJob.findUnique({
          where: { workspaceId_idempotencyKey: { workspaceId, idempotencyKey: key } },
          select: { attempts: { where: { attempt: 1 }, select: { safeMetadata: true } } },
        }).catch(() => null);
        const meta = z.object({ event: z.literal("buffer_tiktok_claimed"), fingerprint: z.string() })
          .safeParse(existing?.attempts[0]?.safeMetadata);
        return meta.success && meta.data.fingerprint === fingerprint ? "already_reserved" : "denied";
      }
    },

    async saveReceipt({ workspaceId: receiptWorkspace, approvalId, fingerprint, providerPostId, providerStatus, dueAt }) {
      if (receiptWorkspace !== workspaceId || !validHash(fingerprint)) throw new Error("Invalid Buffer receipt binding.");
      await database.$transaction(async tx => {
        const job = await tx.publishJob.findUnique({
          where: { workspaceId_idempotencyKey: { workspaceId, idempotencyKey: keyFor(approvalId) } },
          select: { id: true, scheduledFor: true, attempts: { where: { attempt: 1 }, select: { safeMetadata: true } } },
        });
        const claim = z.object({ event: z.literal("buffer_tiktok_claimed"), fingerprint: z.literal(fingerprint) })
          .safeParse(job?.attempts[0]?.safeMetadata);
        if (!job || !claim.success) throw new Error("Buffer receipt has no matching reservation.");
        const matched = providerStatus === "scheduled" && job.scheduledFor?.getTime() === Date.parse(dueAt);
        const state = matched ? "WAITING_FOR_PLATFORM" : "BLOCKED";
        const changed = await tx.publishJob.updateMany({
          where: { id: job.id, workspaceId, internalState: "RUNNING", externalState: "UNKNOWN", externalRequestId: null },
          data: { internalState: state, externalState: matched ? "PROCESSING" : "UNKNOWN", externalRequestId: providerPostId },
        });
        if (changed.count !== 1) throw new Error("Buffer receipt is already recorded or no longer expected.");
        await tx.jobAttempt.create({
          data: { publishJobId: job.id, attempt: 2, state, safeMetadata: { event: "buffer_tiktok_receipt", matched } },
        });
      }, transaction);
    },
  };
}
