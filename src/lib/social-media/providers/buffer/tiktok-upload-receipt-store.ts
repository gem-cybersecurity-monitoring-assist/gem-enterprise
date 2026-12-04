import { Prisma, type PrismaClient } from "@prisma/client";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const id = z.string().trim().min(1).max(256);
const basis = z.object({
  workspaceId: id, organizationId: id, mediaAssetId: id, authorizationId: id,
  sha256: z.string().regex(/^[a-f0-9]{64}$/), size: z.number().int().positive().max(100 * 1024 * 1024),
  mimeType: z.enum(["video/mp4", "video/quicktime", "video/webm"]),
}).strict();
const receipt = basis.extend({ bufferAssetId: id });
type Basis = z.infer<typeof basis>;
type Receipt = z.infer<typeof receipt>;
type Options = {
  database: PrismaClient;
  workspaceId: string;
  organizationId: string;
  enabled: () => boolean;
  // Dedicated secret from managed server storage, not a provider key.
  receiptSigningKey: Uint8Array;
  // Must return the expiration of independently persisted upload-only consent
  // verified in this transaction against the acting user and exact asset proof.
  checkUploadConsent: (tx: Prisma.TransactionClient, asset: Basis) => Promise<Date | null>;
  now?: () => number;
};
const prefix = "buffer-tiktok-video-upload:";
const claimCode = 202;
const receiptCode = 201;
const day = 24 * 60 * 60 * 1000;
const txOptions = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable } as const;
const keyFor = (item: Basis) => ({
  workspaceId_key: { workspaceId: item.workspaceId, key: prefix + item.authorizationId },
});
function requestHash(item: Basis) {
  return createHash("sha256").update(JSON.stringify([
    item.workspaceId, item.organizationId, item.mediaAssetId, item.authorizationId, item.sha256, item.size, item.mimeType,
  ])).digest("hex");
}

/** Unrouted persistence adapter. The scheduler must look up the receipt from the same DB transaction. */
export function createBufferUploadReceiptStore(options: Options) {
  const now = options.now ?? Date.now;
  const configured = options.receiptSigningKey.byteLength >= 32;
  const sign = (item: Receipt) => createHmac("sha256", options.receiptSigningKey)
    .update(JSON.stringify(["gem:buffer-upload-receipt:v1", requestHash(item), item.bufferAssetId])).digest();

  const belongs = (item: Basis) => item.workspaceId === options.workspaceId && item.organizationId === options.organizationId;
  return {
    async reserveUpload(candidate: Basis): Promise<"reserved" | "already_reserved" | "denied"> {
      const item = basis.safeParse(candidate);
      if (!configured || !item.success || !options.enabled() || !belongs(item.data)) return "denied";
      const where = keyFor(item.data);
      const hash = requestHash(item.data);
      try {
        return await options.database.$transaction(async tx => {
          const started = now();
          const consentExpiry = await options.checkUploadConsent(tx, item.data);
          if (!consentExpiry || consentExpiry.getTime() <= started || consentExpiry.getTime() > started + day ||
              !Number.isFinite(consentExpiry.getTime()) || !options.enabled()) return "denied";
          // Retention exceeds consent validity: a cleaned-up claim can't be used to replay the old upload.
          await tx.idempotencyRecord.create({ data: {
            ...where.workspaceId_key, requestHash: hash, statusCode: claimCode,
            response: { state: "reserved" }, expiresAt: new Date(started + 30 * day),
          } });
          return "reserved";
        }, txOptions);
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") return "denied";
        const existing = await options.database.idempotencyRecord.findUnique({ where, select: { requestHash: true, statusCode: true } })
          .catch(() => null);
        return existing?.requestHash === hash && [claimCode, receiptCode].includes(existing.statusCode) ? "already_reserved" : "denied";
      }
    },
    async saveReceipt(candidate: Receipt): Promise<void> {
      const item = receipt.safeParse(candidate);
      if (!configured || !item.success || !belongs(item.data)) throw new Error("Invalid Buffer video receipt.");
      const key = keyFor(item.data).workspaceId_key;
      // This is recording an observed receipt, not authorizing another upload.
      const update = await options.database.idempotencyRecord.updateMany({
        where: { ...key, requestHash: requestHash(item.data), statusCode: claimCode, expiresAt: { gt: new Date(now()) } },
        data: { statusCode: receiptCode, response: { state: "uploaded", ...item.data, signature: sign(item.data).toString("hex") } },
      });
      if (update.count !== 1) throw new Error("No matching unconsumed Buffer upload claim.");
    },
    async verifyReceipt(tx: Prisma.TransactionClient, expected: {
      workspaceId: string; organizationId: string; mediaAssetId: string;
      authorizationId: string; assetSha256: string; bufferAssetId: string;
    }) {
      if (!configured || expected.workspaceId !== options.workspaceId || expected.organizationId !== options.organizationId) return false;
      const stored = await tx.idempotencyRecord.findUnique({
        where: { workspaceId_key: { workspaceId: expected.workspaceId, key: prefix + expected.authorizationId } },
        select: { response: true, statusCode: true, expiresAt: true, requestHash: true },
      });
      if (!stored || stored.statusCode !== receiptCode || stored.expiresAt.getTime() <= now()) return false;
      const parsed = receipt.extend({ state: z.literal("uploaded"), signature: z.string().regex(/^[a-f0-9]{64}$/) }).safeParse(stored.response);
      if (!parsed.success) return false;
      const item = parsed.data;
      if (!timingSafeEqual(sign(item), Buffer.from(item.signature, "hex"))) return false;
      return item.workspaceId === expected.workspaceId && item.organizationId === expected.organizationId &&
        item.mediaAssetId === expected.mediaAssetId && item.authorizationId === expected.authorizationId &&
        item.sha256 === expected.assetSha256 && item.bufferAssetId === expected.bufferAssetId &&
        stored.requestHash === requestHash(item);
    },
  };
}
