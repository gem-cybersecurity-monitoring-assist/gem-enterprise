import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { NextRequest } from "next/server";
import {
  requireSocialConnectorSession,
  requireSocialConnectorWorkspace,
  tokMetricConnectorDatabase,
} from "@/lib/social-media/connector-authority";
import { requirePermission, TokMetricError } from "@/lib/tokmetric/security";
import { readTokMetricClaimEvidence } from "./gateway-claim-preview";

type Input = Parameters<typeof readTokMetricClaimEvidence>[1];
type ExactInputs = Omit<Input, "actorId" | "sessionVersion">;
type ClaimInputs = ExactInputs & { idempotencyKey: string; requestHash: string };
type Claim = { kind: "claimed"; jobId: string } | { kind: "duplicate" | "conflict" };

/**
 * Authenticate trusted gateway authority using the same project binding used by
 * OAuth. Never select the shared Prisma client or trust browser actor fields.
 */
export async function getNativeGatewayAuthority(request: NextRequest, workspaceId: string) {
  const session = await requireSocialConnectorSession(request, true);
  const sessionVersion = session.sessionVersion;
  const database = tokMetricConnectorDatabase(session);
  if (session.authSource !== "supabase_gateway" || !database ||
      typeof sessionVersion !== "number" || !Number.isSafeInteger(sessionVersion) || sessionVersion < 0) {
    throw new TokMetricError(503, "CLAIM_PREVIEW_BACKEND_REQUIRED", "A verified database for this gateway session is required.");
  }
  const membership = await requireSocialConnectorWorkspace(workspaceId, session, database);
  if (!membership) throw new TokMetricError(403, "WORKSPACE_FORBIDDEN", "Workspace membership is required.");
  requirePermission(membership, "publish", "content");
  return { database, workspaceId, actorId: session.userId, sessionVersion };
}

type Authority = Awaited<ReturnType<typeof getNativeGatewayAuthority>>;

function denyIfWriteDisabled(workspaceId: string) {
  // These persistence methods have no HTTP caller. Keep the draft additionally
  // blocked in production and unless a preview is pinned to an isolated workspace.
  if (process.env.VERCEL_ENV !== "preview" ||
      process.env.TOKMETRIC_NATIVE_STORE_FIXTURE_ENABLED !== "true" ||
      process.env.TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_WORKSPACE_ID?.trim() !== workspaceId ||
      process.env.TOKMETRIC_LIVE_PUBLISHING_ENABLED === "true" ||
      process.env.TOKMETRIC_SANDBOX_PUBLISHING_ENABLED === "true") {
    throw new TokMetricError(423, "TOKMETRIC_NATIVE_STORE_DISABLED", "Native fixture writes are disabled.");
  }
}

async function serialize<T>(database: Pick<PrismaClient, "$transaction">, work: (tx: Prisma.TransactionClient) => Promise<T>) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await database.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      const retryable = error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === "P2034" ||
         (error.code === "P2010" && (error.meta?.code === "40001" || error.meta?.code === "40P01")));
      if (!retryable || attempt >= 2) throw error;
    }
  }
}

export function createNativeGatewayStore(authority: Authority) {
  const { database, workspaceId, actorId, sessionVersion } = authority;
  return {
    async reserve(input: ClaimInputs): Promise<Claim> {
      denyIfWriteDisabled(workspaceId);
      if (input.workspaceId !== workspaceId) {
        throw new TokMetricError(403, "WORKSPACE_FORBIDDEN", "Publishing evidence must belong to the authenticated workspace.");
      }
      if (!/^fixture:[A-Za-z0-9_-]{1,100}$/.test(input.idempotencyKey)) {
        throw new TokMetricError(400, "TOKMETRIC_FIXTURE_KEY_REQUIRED", "Only synthetic request keys are accepted.");
      }
      return serialize(database, async tx => {
        const proof = await readTokMetricClaimEvidence(tx, { ...input, actorId, sessionVersion });
        if (!proof || proof.publishLocked) {
          throw new TokMetricError(423, "TOKMETRIC_NATIVE_CLAIM_DENIED", "Current workspace and exact publishing approval are required.");
        }
        const jobId = `fixture-job-${randomUUID()}`;
        const job = await tx.$queryRaw<{ id: string }[]>`
          INSERT INTO public.tokmetric_publish_jobs
            (id,"workspaceId","connectorId","contentId","contentVersionId","requestedById","idempotencyKey",
             "internalState","externalState","objectHash","createdAt","updatedAt")
          VALUES (${jobId},${workspaceId},${input.connectorId},${input.contentId},${input.versionId},
            ${actorId},${input.idempotencyKey},'RUNNING','UNKNOWN',${input.objectHash},NOW(),NOW())
          ON CONFLICT ("workspaceId","idempotencyKey") DO NOTHING RETURNING id
        `;
        if (!job.length) {
          const existing = await tx.publishJob.findUnique({
            where: { workspaceId_idempotencyKey: { workspaceId, idempotencyKey: input.idempotencyKey } },
            include: { attempts: { where: { attempt: 1 }, select: { safeMetadata: true } } },
          });
          const proof = existing?.attempts[0]?.safeMetadata;
          const same = existing?.workspaceId === workspaceId && existing.requestedById === actorId &&
            existing.connectorId === input.connectorId && existing.contentId === input.contentId &&
            existing.contentVersionId === input.versionId && existing.objectHash === input.objectHash &&
            proof && typeof proof === "object" && !Array.isArray(proof) &&
            proof.event === "native_fixture_claimed" && proof.requestHash === input.requestHash &&
            proof.approvalId === input.approvalId && proof.assetId === input.assetId && proof.checksum === input.checksum;
          return { kind: same ? "duplicate" : "conflict" };
        }
        await tx.jobAttempt.create({ data: {
          publishJobId: jobId, attempt: 1, state: "RUNNING",
          safeMetadata: {
            event: "native_fixture_claimed", requestHash: input.requestHash, approvalId: input.approvalId,
            assetId: input.assetId, checksum: input.checksum,
          },
        } });
        return { kind: "claimed", jobId };
      });
    },
    async recordFixtureReceipt(input: { jobId: string; fixtureReceipt: string }) {
      denyIfWriteDisabled(workspaceId);
      if (!/^fixture-job-[a-f0-9-]{36}$/.test(input.jobId) ||
          !/^fixture-[A-Za-z0-9_-]{1,100}$/.test(input.fixtureReceipt)) {
        throw new TokMetricError(400, "TOKMETRIC_FIXTURE_RECEIPT_REQUIRED", "Only synthetic receipt IDs are accepted.");
      }
      return serialize(database, async tx => {
        const result = await tx.publishJob.updateMany({
          where: {
            id: input.jobId, workspaceId, requestedById: actorId, idempotencyKey: { startsWith: "fixture:" },
            internalState: "RUNNING", externalState: "UNKNOWN", externalRequestId: null,
          },
          data: { externalRequestId: input.fixtureReceipt, externalState: "UPLOAD_INITIALIZED" },
        });
        if (result.count === 1) return "saved" as const;
        const job = await tx.publishJob.findFirst({
          where: { id: input.jobId, workspaceId, requestedById: actorId, idempotencyKey: { startsWith: "fixture:" } },
          select: { externalRequestId: true },
        });
        return job?.externalRequestId === input.fixtureReceipt ? "same_receipt" as const : "not_saved" as const;
      });
    },
  };
}
