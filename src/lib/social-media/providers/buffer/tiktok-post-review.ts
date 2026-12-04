import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { contentHash } from "@/lib/tokmetric/security";
import { getBufferConsentPreviewConfig } from "./tiktok-consent-preview-config";

const id = z.string().trim().min(1).max(256);
export const bufferPostReviewInput = z.object({
  contentId: id,
  contentVersionId: id,
  mediaAssetId: id,
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  dueAt: z.string().datetime({ precision: 3 }),
}).strict();

export function getBufferPostReviewConfig() {
  const settings = getBufferConsentPreviewConfig();
  const channelId = process.env.TOKMETRIC_BUFFER_POST_REVIEW_PREVIEW_CHANNEL_ID?.trim();
  const serviceId = process.env.TOKMETRIC_BUFFER_POST_REVIEW_PREVIEW_SERVICE_ID?.trim();
  if (!settings || process.env.TOKMETRIC_BUFFER_POST_REVIEW_PREVIEW_ENABLED !== "true" ||
      !id.safeParse(channelId).success || !id.safeParse(serviceId).success || !channelId || !serviceId) return null;
  return { ...settings, channelId, serviceId };
}
type Policy = {
  workspaceId: string; organizationId: string; channelId: string; serviceId: string; handle: string;
  actor: { userId: string; sessionVersion: number };
};

export async function prepareBufferPostReview(
  database: PrismaClient,
  policy: Policy,
  candidate: z.input<typeof bufferPostReviewInput>,
  now = Date.now,
) {
  const result = bufferPostReviewInput.safeParse(candidate);
  if (!result.success) return null;
  const { dueAt, contentId, contentVersionId, mediaAssetId, sha256 } = result.data;
  const scheduledTime = Date.parse(dueAt);
  const currentTime = now();
  if (scheduledTime <= currentTime + 60_000 || scheduledTime > currentTime + 30 * 24 * 60 * 60 * 1000) return null;
  const { workspaceId, actor } = policy;
  return database.$transaction(async tx => {
    const member = await tx.workspaceMember.findFirst({
      where: {
        workspaceId, userId: actor.userId, status: "active",
        user: { isActive: true, status: "active", sessionVersion: actor.sessionVersion },
        workspace: { globalEmergencyLock: false, publishingDisabled: false, organization: { status: "active" } },
        role: { OR: [{ workspaceId }, { workspaceId: null }], permissions: { some: { action: "publish", scope: { in: ["content", "*"] } } } },
      },
      select: { id: true },
    });
    if (!member) return null;
    const version = await tx.contentVersion.findFirst({
      where: { id: contentVersionId, contentId, content: { workspaceId, currentVersionId: contentVersionId, state: "APPROVED" } },
      select: { objectHash: true, script: true, caption: true, hashtags: true, settings: true, mediaAssetIds: true },
    });
    if (!version || version.mediaAssetIds.length !== 1 || version.mediaAssetIds[0] !== mediaAssetId) return null;
    const { objectHash, ...immutable } = version;
    if (contentHash(immutable) !== objectHash || (version.caption?.length ?? 0) > 2200) return null;
    const asset = await tx.mediaAsset.findFirst({
      where: { id: mediaAssetId, workspaceId, ownerId: actor.userId, checksum: sha256,
        mimeType: { in: ["video/mp4", "video/quicktime", "video/webm"] } },
      select: { fileName: true, checksum: true },
    });
    if (!asset) return null;
    const details = {
      handle: policy.handle, fileName: asset.fileName, sha256: asset.checksum, caption: version.caption ?? "", dueAt,
    };
    // A fingerprint detects edits in a review. It is not consent, proof of a Buffer upload, or a posting authorization.
    const reviewHash = contentHash({
      workspaceId, actorId: actor.userId, contentVersionId, objectHash, mediaAssetId,
      organizationId: policy.organizationId, channelId: policy.channelId, serviceId: policy.serviceId, ...details,
    });
    return { ...details, reviewHash, status: "preview_only" as const, approved: false as const, scheduled: false as const };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
