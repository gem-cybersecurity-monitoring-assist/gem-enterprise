import { beforeEach, describe, expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({
  job: vi.fn(), receipt: vi.fn(), transaction: vi.fn(), update: vi.fn(),
  lookupAttempt: vi.fn(), saveAttempt: vi.fn(), credential: vi.fn(), audit: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: {
  publishJob: { findFirst: stubs.job }, $transaction: stubs.transaction,
} }));
vi.mock("@/lib/tokmetric/oauth/connectors", () => ({ getAuthorizedTikTokCredential: stubs.credential }));
vi.mock("@/lib/tokmetric/security", () => ({
  TokMetricError: class extends Error {
    constructor(readonly status: number, readonly code: string, message: string) { super(message); }
  },
  emitTokMetricAudit: stubs.audit,
}));
vi.mock("@/lib/tokmetric/publishing/tiktok", () => ({ fetchTikTokPublishStatus: stubs.receipt }));

import { refreshVideoPublishStatus } from "@/lib/tokmetric/publishing/service";

const input = { workspaceId: "wrk", jobId: "job", actorId: "owner", correlationId: "audit-id" };

beforeEach(() => {
  vi.resetAllMocks();
  stubs.job.mockResolvedValue({ id: "job", connectorId: "connector", externalRequestId: "original" });
  stubs.credential.mockResolvedValue({ accessToken: "fixture-only" });
  stubs.transaction.mockImplementation(async (run) => run({
    publishJob: { updateMany: stubs.update },
    jobAttempt: { findFirst: stubs.lookupAttempt, create: stubs.saveAttempt },
  }));
  stubs.update.mockResolvedValue({ count: 1 });
  stubs.lookupAttempt.mockResolvedValue({ attempt: 7 });
});

describe("TokMetric durable delivery status", () => {
  it("rejects a stale processing reply after another poll records a final state", async () => {
    stubs.receipt.mockResolvedValue({ status: "PROCESSING_UPLOAD", isFinal: false, succeeded: false });
    stubs.update.mockResolvedValue({ count: 0 });
    await expect(refreshVideoPublishStatus(input)).rejects.toMatchObject({ code: "PUBLISH_STATUS_ALREADY_RESOLVED" });
    expect(stubs.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "job", workspaceId: "wrk", connectorId: "connector", externalRequestId: "original",
        OR: [{ internalState: { notIn: ["COMPLETED", "FAILED", "CANCELLED"] } }] },
    }));
    expect(stubs.saveAttempt).not.toHaveBeenCalled();
    expect(stubs.audit).not.toHaveBeenCalled();
  });

  it("attaches a later public ID to the original confirmed job without resubmitting", async () => {
    const status = { status: "PUBLISH_COMPLETE", isFinal: true, succeeded: true,
      publiclyAvailablePostIds: ["7358567111564565766"] };
    stubs.receipt.mockResolvedValue(status);
    await expect(refreshVideoPublishStatus(input)).resolves.toMatchObject({
      externalState: "PUBLISHED_CONFIRMED", ...status,
    });
    expect(stubs.receipt).toHaveBeenCalledWith("fixture-only", "original");
    expect(stubs.update.mock.calls[0][0].where.OR[1]).toEqual({
      internalState: "COMPLETED", externalState: "PUBLISHED_CONFIRMED",
    });
    expect(stubs.saveAttempt).toHaveBeenCalledWith({
      data: { publishJobId: "job", attempt: 8, state: "COMPLETED", safeMetadata: status },
    });
  });

  it("does not report a result when writing its delivery evidence fails", async () => {
    stubs.receipt.mockResolvedValue({ status: "PUBLISH_COMPLETE", isFinal: true, succeeded: true });
    stubs.saveAttempt.mockRejectedValue(new Error("storage failure"));
    await expect(refreshVideoPublishStatus(input)).rejects.toThrow("storage failure");
    expect(stubs.transaction).toHaveBeenCalledOnce();
    expect(stubs.audit).not.toHaveBeenCalled();
  });
});
