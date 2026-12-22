import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";

const action = "tokmetric.buffer.video_upload_consent";
const channel = "buffer_backend";
const ttlMs = 15 * 60_000;
const mimeTypes = ["video/mp4", "video/quicktime", "video/webm"] as const;
const mime = z.enum(mimeTypes);
const checksum = z.string().regex(/^[a-f0-9]{64}$/);
const nonce = z.string().uuid();

export const bufferUploadConsentInput = z.object({
  mediaAssetId: z.string().min(1).max(256),
  sha256: checksum,
  consentToTransferThisFileToBuffer: z.literal(true),
}).strict();

const recorded = z.object({
  sessionVersion: z.number().int().nonnegative(), organizationId: z.string().min(1),
  sha256: checksum, mimeType: mime, size: z.number().int().positive(),
  expiresAt: z.string().datetime(), issuedAt: z.string().datetime(),
  signature: checksum,
}).strict();

type Policy = {
  workspaceId: string; organizationId: string;
  actor: { userId: string; sessionVersion: number };
  signingKey: Uint8Array;
  enabled: () => boolean;
  now?: () => number;
};
type AssetEvidence = { workspaceId: string; organizationId: string; mediaAssetId: string;
  authorizationId: string; sha256: string; size: number; mimeType: string };
type Claims = Omit<z.infer<typeof recorded>, "signature">;

function signature(policy: Policy, authorizationId: string, assetId: string, claims: Claims) {
  return createHmac("sha256", policy.signingKey).update(JSON.stringify([
    "gem:buffer-upload-consent:v1", authorizationId, assetId, policy.workspaceId, policy.actor.userId,
    claims.sessionVersion, claims.organizationId, claims.sha256, claims.mimeType, claims.size, claims.issuedAt, claims.expiresAt,
  ])).digest();
}

function usable(policy: Policy) {
  return policy.enabled() && policy.signingKey.byteLength >= 32 &&
    !!policy.workspaceId && !!policy.organizationId && !!policy.actor.userId &&
    Number.isSafeInteger(policy.actor.sessionVersion) && policy.actor.sessionVersion >= 0;
}

async function currentAsset(tx: Prisma.TransactionClient, policy: Policy, id: string, sha256: string) {
  const { workspaceId, actor } = policy;
  const verified = await tx.workspaceMember.findFirst({
    where: {
      workspaceId, userId: actor.userId, status: "active",
      user: { isActive: true, status: "active", sessionVersion: actor.sessionVersion },
      workspace: { publishingDisabled: false, globalEmergencyLock: false, organization: { status: "active" } },
      role: { OR: [{ workspaceId }, { workspaceId: null }], permissions: { some: { action: "publish", scope: { in: ["content", "*"] } } } },
    },
    select: { id: true },
  });
  if (!verified) return null;
  return tx.mediaAsset.findFirst({
    where: {
      id, workspaceId, ownerId: actor.userId, checksum: sha256,
      mimeType: { in: [...mimeTypes] }, fileSize: { gt: 0, lte: 100 * 1024 * 1024 },
    },
    select: { id: true, mimeType: true, fileSize: true },
  });
}

/** Records private file transfer consent only; never uploads, schedules, or returns a credential. */
export async function recordBufferUploadConsent(
  database: PrismaClient, policy: Policy, candidate: z.input<typeof bufferUploadConsentInput>,
) {
  const input = bufferUploadConsentInput.safeParse(candidate);
  if (!input.success || !usable(policy)) return null;
  return database.$transaction(async tx => {
    const asset = await currentAsset(tx, policy, input.data.mediaAssetId, input.data.sha256);
    const parsedMime = mime.safeParse(asset?.mimeType);
    if (!asset || !parsedMime.success || !usable(policy)) return null;
    const started = (policy.now ?? Date.now)();
    const authorizationId = randomUUID();
    const claims = {
      organizationId: policy.organizationId, sessionVersion: policy.actor.sessionVersion,
      sha256: input.data.sha256, size: asset.fileSize, mimeType: parsedMime.data,
      issuedAt: new Date(started).toISOString(), expiresAt: new Date(started + ttlMs).toISOString(),
    };
    await tx.auditEvent.create({ data: {
      workspaceId: policy.workspaceId, actorId: policy.actor.userId, action, entityType: "media_asset",
      entityId: asset.id, correlationId: authorizationId, outcome: "accepted", sourceChannel: channel,
      safeMetadata: { ...claims, signature: signature(policy, authorizationId, asset.id, claims).toString("hex") },
    } });
    return { authorizationId, expiresAt: claims.expiresAt, uploaded: false as const, scheduled: false as const };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

/** Used inside the upload claim transaction; fresh authorization and immutable evidence both have to agree. */
export function createBufferUploadConsentCheck(policy: Policy) {
  return async (tx: Prisma.TransactionClient, expected: AssetEvidence): Promise<Date | null> => {
    if (!usable(policy) || expected.workspaceId !== policy.workspaceId ||
        expected.organizationId !== policy.organizationId || !nonce.safeParse(expected.authorizationId).success) return null;
    const record = await tx.auditEvent.findMany({
      where: {
        workspaceId: policy.workspaceId, actorId: policy.actor.userId, action, entityType: "media_asset",
        entityId: expected.mediaAssetId, correlationId: expected.authorizationId, outcome: "accepted", sourceChannel: channel,
      },
      select: { safeMetadata: true },
      take: 2,
    });
    if (record.length !== 1) return null;
    const data = recorded.safeParse(record[0]?.safeMetadata);
    if (!data.success) return null;
    const { signature: supplied, ...claims } = data.data;
    if (!timingSafeEqual(signature(policy, expected.authorizationId, expected.mediaAssetId, claims), Buffer.from(supplied, "hex"))) return null;
    const now = (policy.now ?? Date.now)();
    const start = Date.parse(claims.issuedAt);
    const expires = Date.parse(claims.expiresAt);
    if (claims.organizationId !== expected.organizationId || claims.sessionVersion !== policy.actor.sessionVersion ||
        claims.sha256 !== expected.sha256 || claims.mimeType !== expected.mimeType || claims.size !== expected.size ||
        start > now || expires <= now || expires - start !== ttlMs) return null;
    const asset = await currentAsset(tx, policy, expected.mediaAssetId, expected.sha256);
    return asset?.mimeType === expected.mimeType && asset.fileSize === expected.size ? new Date(expires) : null;
  };
}
