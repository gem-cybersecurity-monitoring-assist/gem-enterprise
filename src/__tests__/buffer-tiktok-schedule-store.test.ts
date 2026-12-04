import { Prisma, type PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { bufferScheduleFingerprint } from "@/lib/social-media/providers/buffer/tiktok-scheduling";
import { contentHash } from "@/lib/tokmetric/security";
import { BUFFER_TIKTOK_APPROVAL_ACTION, createBufferTikTokScheduleStore } from "@/lib/social-media/providers/buffer/tiktok-schedule-store";

const workspaceId = "workspace";
const dueAt = "2030-01-02T00:00:00.000Z";
const assetSha256 = "e".repeat(64);
const target = { workspaceId, organizationId: "org", channelId: "pinned", serviceId: "account" };
const request = { workspaceId, approvalId: "approval", contentVersionId: "version", assetSha256,
  bufferAssetId: "provider-asset", caption: "Approved caption", dueAt };
const fingerprint = bufferScheduleFingerprint(request, target);
const input = { workspaceId, approvalId: "approval", fingerprint, request, target };
const when = new Date("2030-01-01T00:00:00.000Z");
const payload = {
  script: null, caption: request.caption, hashtags: [],
  mediaAssetIds: ["asset"],
  settings: { bufferTikTok: { ...target, mediaAssetId: "asset", authorizationId: "upload-consent", assetSha256,
    bufferAssetId: request.bufferAssetId, dueAt, consentToSchedule: true, rightsConfirmed: true } },
};
const objectHash = contentHash(payload);
const approval = {
  objectHash, contentId: "content",
  decisions: [{ actorId: "independent-approver", decision: "approve", objectHash, createdAt: when }],
  contentVersion: { ...payload, id: request.contentVersionId, objectHash, contentId: "content",
    content: { workspaceId, currentVersionId: request.contentVersionId, state: "APPROVED" },
    reviews: [{ workspaceId, contentId: "content", contentVersionId: "version", result: "PASS", createdAt: when }] },
};

function fixtures() {
  const tx = {
    user: { findUnique: vi.fn(async () => ({ isActive: true, status: "active", sessionVersion: 3 })) },
    workspaceMember: { findFirst: vi.fn<() => Promise<{ id: string } | null>>(async () => ({ id: "member" })) },
    approvalRequest: { findFirst: vi.fn<() => Promise<typeof approval | null>>(async () => approval) },
    mediaAsset: { findFirst: vi.fn(async () => ({ id: "asset" })) },
    publishJob: {
      create: vi.fn(),
      findUnique: vi.fn(async () => ({ id: "job", scheduledFor: new Date(dueAt),
        attempts: [{ safeMetadata: { event: "buffer_tiktok_claimed", fingerprint } }] })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    jobAttempt: { create: vi.fn() },
  };
  const database = {
    $transaction: vi.fn(async (run: (txArg: typeof tx) => Promise<unknown>) => run(tx)),
    publishJob: tx.publishJob,
  };
  const enabled = vi.fn(() => true);
  const verifyAssetReceipt = vi.fn(async () => true);
  const store = createBufferTikTokScheduleStore({ database: database as unknown as PrismaClient,
    actor: { userId: "requester", sessionVersion: 3 }, workspaceId, enabled, verifyAssetReceipt, now: () => +when });
  return { store, tx, database, enabled, verifyAssetReceipt };
}

describe("Buffer TikTok scheduling reservation", () => {
  it("reserves on the scoped workspace and exact decision before any provider call", async () => {
    const f = fixtures();
    expect(await f.store.reserveApprovedSchedule(input)).toBe("reserved");
    expect(f.database.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "Serializable" });
    expect(f.tx.approvalRequest.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      action: BUFFER_TIKTOK_APPROVAL_ACTION, requestedById: "requester", state: "APPROVED",
    }) }));
    expect(f.tx.publishJob.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      workspaceId, idempotencyKey: "buffer-schedule:approval", externalState: "UNKNOWN",
    }) }));
  });

  it("blocks without explicit enablement or a scoped publishing membership", async () => {
    const f = fixtures();
    f.enabled.mockReturnValueOnce(false);
    expect(await f.store.reserveApprovedSchedule(input)).toBe("denied");
    expect(f.database.$transaction).not.toHaveBeenCalled();
    f.tx.workspaceMember.findFirst.mockResolvedValueOnce(null);
    expect(await f.store.reserveApprovedSchedule(input)).toBe("denied");
    expect(f.tx.approvalRequest.findFirst).not.toHaveBeenCalled();
    expect(f.tx.publishJob.create).not.toHaveBeenCalled();
  });

  it("checks approver permission separately and rejects missing media receipt", async () => {
    const f = fixtures();
    f.tx.workspaceMember.findFirst.mockResolvedValueOnce({ id: "member" }).mockResolvedValueOnce(null);
    expect(await f.store.reserveApprovedSchedule(input)).toBe("denied");
    f.verifyAssetReceipt.mockResolvedValueOnce(false);
    expect(await f.store.reserveApprovedSchedule(input)).toBe("denied");
    expect(f.tx.publishJob.create).not.toHaveBeenCalled();
  });

  it.each([
    { caption: "edited" }, { dueAt: "2030-01-03T00:00:00.000Z" }, { bufferAssetId: "other-asset" },
  ])("denies edited approved input %j", async overrides => {
    const f = fixtures();
    const changed = { ...request, ...overrides };
    expect(await f.store.reserveApprovedSchedule({ ...input, request: changed,
      fingerprint: bufferScheduleFingerprint(changed, target) })).toBe("denied");
    expect(f.tx.publishJob.create).not.toHaveBeenCalled();
  });

  it("rejects an account change and a revoked newest decision", async () => {
    const f = fixtures();
    const changedTarget = { ...target, serviceId: "wrong-account" };
    expect(await f.store.reserveApprovedSchedule({ ...input, target: changedTarget,
      fingerprint: bufferScheduleFingerprint(request, changedTarget) })).toBe("denied");
    f.tx.approvalRequest.findFirst.mockResolvedValueOnce({
      ...approval, decisions: [{ ...approval.decisions[0], decision: "revoke" }],
    });
    expect(await f.store.reserveApprovedSchedule(input)).toBe("denied");
    expect(f.tx.publishJob.create).not.toHaveBeenCalled();
  });

  it("does not acquire a duplicate claim after a unique collision", async () => {
    const f = fixtures();
    f.tx.publishJob.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("collision", {
      code: "P2002", clientVersion: "fixture",
    }));
    expect(await f.store.reserveApprovedSchedule(input)).toBe("already_reserved");
  });

  it("records a matched receipt as waiting for the platform, never published", async () => {
    const f = fixtures();
    await f.store.saveReceipt({ workspaceId, approvalId: "approval", fingerprint, dueAt, providerPostId: "post", providerStatus: "scheduled" });
    expect(f.tx.publishJob.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: {
      internalState: "WAITING_FOR_PLATFORM", externalState: "PROCESSING", externalRequestId: "post",
    } }));
    expect(f.tx.jobAttempt.create).toHaveBeenCalledTimes(1);
  });

  it("rejects unbound receipts and never overwrites a prior provider response", async () => {
    const f = fixtures();
    const receipt = { workspaceId, approvalId: "approval", fingerprint, dueAt, providerPostId: "post", providerStatus: "scheduled" };
    await expect(f.store.saveReceipt({ ...receipt, fingerprint: "b".repeat(64) })).rejects.toThrow("matching reservation");
    expect(f.tx.publishJob.updateMany).not.toHaveBeenCalled();
    f.tx.publishJob.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(f.store.saveReceipt(receipt)).rejects.toThrow("already recorded");
    expect(f.tx.jobAttempt.create).not.toHaveBeenCalled();
  });
});
