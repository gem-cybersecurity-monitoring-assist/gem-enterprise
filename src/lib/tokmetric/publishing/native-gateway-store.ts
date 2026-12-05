import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { NextRequest } from "next/server";
import {
  requireSocialConnectorSession,
  requireSocialConnectorWorkspace,
  tokMetricConnectorDatabase,
} from "@/lib/social-media/connector-authority";
import { requirePermission, TokMetricError } from "@/lib/tokmetric/security";
import { validateStoredNativeGrant } from "./native-grant-evidence";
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

const fixtureStatuses = ["PROCESSING_UPLOAD", "PUBLISH_COMPLETE", "FAILED"] as const;
type FixtureStatus = typeof fixtureStatuses[number];
type FixtureReceiptInput = { jobId: string; fixtureReceipt: string };

function validateFixtureStatusInput(input: FixtureReceiptInput) {
  if (!/^fixture-job-[a-f0-9-]{36}$/.test(input.jobId) ||
      !/^fixture-[A-Za-z0-9_-]{1,100}$/.test(input.fixtureReceipt)) {
    throw new TokMetricError(400, "TOKMETRIC_FIXTURE_RECEIPT_REQUIRED", "Only synthetic receipt IDs are accepted.");
  }
}

function fixtureStatusFromMetadata(metadata: Prisma.JsonValue | null): FixtureStatus | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata) ||
      metadata.event !== "native_fixture_status" || metadata.source !== "fake-provider" ||
      !fixtureStatuses.includes(metadata.status as FixtureStatus)) return null;
  return metadata.status as FixtureStatus;
}

async function scopedFixtureStatus(
  database: Pick<PrismaClient, "$queryRaw">,
  authority: Authority,
  input: FixtureReceiptInput,
  lock: boolean,
) {
  const { workspaceId, actorId, sessionVersion } = authority;
  const rows = await database.$queryRaw<{ id: string; attemptId: string | null; safeMetadata: Prisma.JsonValue | null }[]>(Prisma.sql`
    SELECT j.id, a.id AS "attemptId", a."safeMetadata"
    FROM public.tokmetric_publish_jobs j
    JOIN public.tokmetric_workspaces w ON w.id = j."workspaceId"
    JOIN public.tokmetric_organizations o ON o.id = w."organizationId" AND o.status = 'active'
    JOIN public.tokmetric_workspace_members m ON m."workspaceId" = w.id AND m."userId" = ${actorId} AND m.status = 'active'
    JOIN public.users u ON u.id = m."userId" AND u."isActive" AND u.status = 'active' AND u."sessionVersion" = ${sessionVersion}
    JOIN public.tokmetric_roles r ON r.id = m."roleId" AND r."workspaceId" = w.id
    JOIN public.tokmetric_permissions p ON p."roleId" = r.id AND p.action = 'publish' AND p.scope IN ('content', '*')
    JOIN public.tokmetric_connectors t ON t.id = j."connectorId" AND t."workspaceId" = w.id
      AND t.provider = 'TIKTOK_CONTENT_POSTING_API' AND t.state = 'CONNECTED'
      AND t."disabledAt" IS NULL AND 'video.publish' = ANY (t."grantedScopes")
    LEFT JOIN public.tokmetric_job_attempts a ON a."publishJobId" = j.id AND a.attempt = 2
    WHERE j.id = ${input.jobId} AND w.id = ${workspaceId} AND j."requestedById" = ${actorId}
      AND j."idempotencyKey" LIKE 'fixture:%'
      AND j."externalRequestId" = ${input.fixtureReceipt}
      AND j."internalState" = 'RUNNING' AND j."externalState" = 'UPLOAD_INITIALIZED'
      AND NOT (w."globalEmergencyLock" OR w."publishingDisabled" OR w."connectorDisabled")
    LIMIT 1 ${lock ? Prisma.sql`FOR UPDATE OF j` : Prisma.empty}
  `);
  return rows[0] ?? null;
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
    /**
     * Read persisted fixture recovery evidence without decrypting credentials,
     * refreshing tokens, calling TikTok, or treating a receipt as delivery.
     * Reconcile current membership and session version in the same SQL snapshot.
     */
    async readFixtureRecovery(input: { jobId: string; environment: "sandbox" | "production" }) {
      denyIfWriteDisabled(workspaceId);
      if (!/^fixture-job-[a-f0-9-]{36}$/.test(input.jobId) ||
          !["sandbox", "production"].includes(input.environment)) {
        throw new TokMetricError(400, "TOKMETRIC_FIXTURE_KEY_REQUIRED", "Only scoped fixture status is accepted.");
      }
      const referenceType = `oauth:${input.environment}`;
      const rows = await database.$queryRaw<{
        internalState: string; externalState: string; hasFixtureReceipt: boolean;
        credentialReferencePresent: boolean; credentialReferenceFresh: boolean;
      }[]>`
        SELECT j."internalState"::text AS "internalState", j."externalState"::text AS "externalState",
          COALESCE(j."externalRequestId" LIKE 'fixture-%', false) AS "hasFixtureReceipt",
          (ref.id IS NOT NULL) AS "credentialReferencePresent",
          COALESCE(ref."expiresAt" > CURRENT_TIMESTAMP + INTERVAL '60 seconds', false) AS "credentialReferenceFresh"
        FROM public.tokmetric_publish_jobs j
        JOIN public.tokmetric_workspaces w ON w.id = j."workspaceId"
        JOIN public.tokmetric_organizations o ON o.id = w."organizationId" AND o.status = 'active'
        JOIN public.tokmetric_workspace_members m ON m."workspaceId" = w.id AND m."userId" = ${actorId} AND m.status = 'active'
        JOIN public.users u ON u.id = m."userId" AND u."isActive" AND u.status = 'active' AND u."sessionVersion" = ${sessionVersion}
        JOIN public.tokmetric_roles r ON r.id = m."roleId" AND r."workspaceId" = w.id
        JOIN public.tokmetric_permissions p ON p."roleId" = r.id AND p.action = 'publish' AND p.scope IN ('content', '*')
        JOIN public.tokmetric_connectors t ON t.id = j."connectorId" AND t."workspaceId" = w.id
          AND t.provider = 'TIKTOK_CONTENT_POSTING_API' AND t.state = 'CONNECTED'
          AND t."disabledAt" IS NULL AND 'video.publish' = ANY (t."grantedScopes")
        LEFT JOIN public.tokmetric_connector_credential_references ref ON ref."connectorId" = t.id
          AND ref."referenceType" = ${referenceType}
        WHERE j.id = ${input.jobId} AND w.id = ${workspaceId} AND j."requestedById" = ${actorId}
          AND j."idempotencyKey" LIKE 'fixture:%'
          AND (j."externalRequestId" IS NULL OR j."externalRequestId" LIKE 'fixture-%')
          AND NOT (w."globalEmergencyLock" OR w."publishingDisabled" OR w."connectorDisabled")
        LIMIT 1
      `;
      const row = rows[0];
      if (!row) return null;
      return {
        internalState: row.internalState, externalState: row.externalState,
        hasFixtureReceipt: row.hasFixtureReceipt,
        credentialReferencePresent: row.credentialReferencePresent,
        credentialReferenceFresh: row.credentialReferenceFresh,
        credentialGrantVerified: false, providerQueried: false, published: false,
      } as const;
    },
    /**
     * Local encrypted grant evidence only. Never refresh, return tokens, call
     * a provider, or claim that the approved app/account is verified.
     */
    async readFixtureGrantEvidence(input: { jobId: string; environment: "sandbox" | "production" }) {
      denyIfWriteDisabled(workspaceId);
      if (!/^fixture-job-[a-f0-9-]{36}$/.test(input.jobId) ||
          !["sandbox", "production"].includes(input.environment)) {
        throw new TokMetricError(400, "TOKMETRIC_FIXTURE_KEY_REQUIRED", "Only scoped fixture status is accepted.");
      }
      const referenceType = `oauth:${input.environment}`;
      const rows = await database.$queryRaw<{
        externalAccountId: string | null; grantedScopes: string[]; secretRef: string; expiresAt: Date | null;
      }[]>`
        SELECT t."externalAccountId", t."grantedScopes", ref."secretRef", ref."expiresAt"
        FROM public.tokmetric_publish_jobs j
        JOIN public.tokmetric_workspaces w ON w.id = j."workspaceId"
        JOIN public.tokmetric_organizations o ON o.id = w."organizationId" AND o.status = 'active'
        JOIN public.tokmetric_workspace_members m ON m."workspaceId" = w.id AND m."userId" = ${actorId} AND m.status = 'active'
        JOIN public.users u ON u.id = m."userId" AND u."isActive" AND u.status = 'active' AND u."sessionVersion" = ${sessionVersion}
        JOIN public.tokmetric_roles r ON r.id = m."roleId" AND r."workspaceId" = w.id
        JOIN public.tokmetric_permissions p ON p."roleId" = r.id AND p.action = 'publish' AND p.scope IN ('content', '*')
        JOIN public.tokmetric_connectors t ON t.id = j."connectorId" AND t."workspaceId" = w.id
          AND t.provider = 'TIKTOK_CONTENT_POSTING_API' AND t.state = 'CONNECTED'
          AND t."disabledAt" IS NULL AND 'video.publish' = ANY (t."grantedScopes")
        JOIN public.tokmetric_connector_credential_references ref ON ref."connectorId" = t.id
          AND ref."referenceType" = ${referenceType}
        WHERE j.id = ${input.jobId} AND w.id = ${workspaceId} AND j."requestedById" = ${actorId}
          AND j."idempotencyKey" LIKE 'fixture:%'
          AND (j."externalRequestId" IS NULL OR j."externalRequestId" LIKE 'fixture-%')
          AND NOT (w."globalEmergencyLock" OR w."publishingDisabled" OR w."connectorDisabled")
        LIMIT 1
      `;
      return {
        storedGrantValidated: rows.length === 1 &&
          validateStoredNativeGrant(rows[0], input.environment),
        providerQueried: false, published: false,
      } as const;
    },
    /**
     * Record synthetic provider polling evidence separately from real job state.
     * An exact terminal observation is immutable, including across clients.
     * No real provider is called and no job becomes published or uploaded.
     */
    async recordFixtureStatus(input: FixtureReceiptInput & { status: FixtureStatus }) {
      denyIfWriteDisabled(workspaceId);
      validateFixtureStatusInput(input);
      if (!fixtureStatuses.includes(input.status)) {
        throw new TokMetricError(400, "TOKMETRIC_FIXTURE_STATUS_REQUIRED", "Only known synthetic status is accepted.");
      }
      return serialize(database, async tx => {
        const row = await scopedFixtureStatus(tx, authority, input, true);
        if (!row) return "not_saved" as const;
        const previous = fixtureStatusFromMetadata(row.safeMetadata);
        if (row.attemptId && !previous) return "not_saved" as const;
        if (previous === input.status) return "same_status" as const;
        if (previous && previous !== "PROCESSING_UPLOAD") return "not_saved" as const;
        const safeMetadata = { event: "native_fixture_status", source: "fake-provider", status: input.status };
        if (row.attemptId) {
          await tx.jobAttempt.update({ where: { id: row.attemptId }, data: { safeMetadata } });
        } else {
          await tx.jobAttempt.create({ data: { publishJobId: row.id, attempt: 2, state: "RUNNING", safeMetadata } });
        }
        return "saved" as const;
      });
    },
    async readFixtureStatus(input: FixtureReceiptInput) {
      denyIfWriteDisabled(workspaceId);
      validateFixtureStatusInput(input);
      const row = await scopedFixtureStatus(database, authority, input, false);
      if (!row) return null;
      return { fixtureStatus: fixtureStatusFromMetadata(row.safeMetadata),
        simulated: true, providerQueried: false, published: false } as const;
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
