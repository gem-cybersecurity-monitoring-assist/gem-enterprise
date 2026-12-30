import { Prisma, type PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { createBufferUploadReceiptStore } from "@/lib/social-media/providers/buffer/tiktok-upload-receipt-store";

const time = Date.parse("2030-01-01T00:00:00.000Z");
const basis = { workspaceId: "workspace", organizationId: "org", mediaAssetId: "video", authorizationId: "consent",
  sha256: "c".repeat(64), size: 4, mimeType: "video/mp4" as const };
const receipt = { ...basis, bufferAssetId: "asset" };

function fixture() {
  let row: { requestHash: string; statusCode: number; response: unknown; expiresAt: Date } | null = null;
  const delegate = {
    create: vi.fn(async ({ data }: { data: NonNullable<typeof row> }) => {
      if (row) throw new Prisma.PrismaClientKnownRequestError("unique", { code: "P2002", clientVersion: "test" });
      row = data;
      return data;
    }),
    findUnique: vi.fn(async () => row),
    updateMany: vi.fn(async ({ where, data }: { where: { requestHash: string; statusCode: number };
      data: { response: unknown; statusCode: number } }) => {
      if (!row || row.statusCode !== where.statusCode || row.requestHash !== where.requestHash) return { count: 0 };
      row = { ...row, ...data };
      return { count: 1 };
    }),
  };
  const tx = { idempotencyRecord: delegate };
  const db = { ...tx, $transaction: vi.fn(async (work: (t: typeof tx) => Promise<unknown>) => work(tx)) };
  const checkUploadConsent = vi.fn<() => Promise<Date | null>>(async () => new Date(time + 60_000));
  const enabled = vi.fn(() => true);
  const store = createBufferUploadReceiptStore({
    database: db as unknown as PrismaClient, workspaceId: basis.workspaceId, organizationId: basis.organizationId,
    enabled, receiptSigningKey: new Uint8Array(32).fill(5), checkUploadConsent, now: () => time,
  });
  const verify = (overrides: Partial<Parameters<typeof store.verifyReceipt>[1]> = {}) => store.verifyReceipt(
    tx as unknown as Prisma.TransactionClient,
    { ...receipt, assetSha256: basis.sha256, ...overrides },
  );
  return { store, enabled, checkUploadConsent, delegate, verify, read: () => row };
}

describe("trusted Buffer media receipt store", () => {
  it("requires bounded, verified upload-only consent and a pinned workspace", async () => {
    const f = fixture();
    expect(await f.store.reserveUpload({ ...basis, organizationId: "other" })).toBe("denied");
    f.checkUploadConsent.mockResolvedValueOnce(null).mockResolvedValueOnce(new Date(time + 172_800_000));
    expect(await f.store.reserveUpload(basis)).toBe("denied");
    expect(await f.store.reserveUpload(basis)).toBe("denied");
    expect(f.delegate.create).not.toHaveBeenCalled();
  });

  it("deduplicates a repeated attempt and denies conflicting data with the same consent", async () => {
    const f = fixture();
    expect(await f.store.reserveUpload(basis)).toBe("reserved");
    expect(await f.store.reserveUpload(basis)).toBe("already_reserved");
    expect(await f.store.reserveUpload({ ...basis, size: 8 })).toBe("denied");
  });

  it("verifies only the exact committed receipt and never overwrites it", async () => {
    const f = fixture();
    await expect(f.store.saveReceipt(receipt)).rejects.toThrow("unconsumed");
    await expect(f.store.reserveUpload(basis)).resolves.toBe("reserved");
    expect(await f.verify()).toBe(false);
    await f.store.saveReceipt(receipt);
    expect(await f.verify()).toBe(true);
    expect(await f.verify({ bufferAssetId: "wrong" })).toBe(false);
    expect(await f.verify({ assetSha256: "b".repeat(64) })).toBe(false);
    await expect(f.store.saveReceipt(receipt)).rejects.toThrow("unconsumed");
  });

  it("rejects a modified provider asset ID even when the caller supplies the same ID", async () => {
    const f = fixture();
    await f.store.reserveUpload(basis);
    await f.store.saveReceipt(receipt);
    const row = f.read()!;
    f.delegate.findUnique.mockResolvedValueOnce({
      ...row, response: { ...(row.response as object), bufferAssetId: "substituted" },
    });
    expect(await f.verify({ bufferAssetId: "substituted" })).toBe(false);
  });
});
