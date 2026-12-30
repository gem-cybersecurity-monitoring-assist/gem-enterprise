import { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  actor: "actor-a",
  initialize: vi.fn(),
  update: vi.fn(),
  audit: vi.fn(),
  create: vi.fn(),
  findUnique: vi.fn(),
  checksum: "a".repeat(64),
  approvalId: "approval-1",
  approvalState: "APPROVED",
  expiry: null as Date | null,
  commentDisabled: false,
}));

vi.mock("@/lib/db", () => ({ db: {
  content: { findFirst: async () => ({ id: "content", currentVersionId: "version", state: "APPROVED" }) },
  contentVersion: { findUnique: async () => ({ id: "version", contentId: "content", objectHash: "approved-hash", mediaAssetIds: ["asset"] }) },
  approvalRequest: { findFirst: async () => ({ id: mock.approvalId, state: mock.approvalState, expiresAt: mock.expiry, requestedById: "owner", decisions: [
    { decision: "approve", actorId: "reviewer", objectHash: "approved-hash" },
  ] }) },
  mediaAsset: { findFirst: async () => ({
    id: "asset", mimeType: "video/mp4", fileSize: 16_000, checksum: mock.checksum,
  }) },
  publishJob: { create: mock.create, findUnique: mock.findUnique, update: mock.update },
  jobAttempt: { count: async () => 1, create: vi.fn() },
} }));

vi.mock("@/lib/tokmetric/security", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/tokmetric/security")>(),
  requireActiveTokMetricSession: async () => ({ userId: mock.actor }),
  requireWorkspaceAccess: async () => ({ role: "administrator" }),
  requirePermission: vi.fn(),
  enforceEmergencyLocks: vi.fn(),
  emitTokMetricAudit: mock.audit,
  emitDomainEvent: vi.fn(),
}));

vi.mock("@/lib/tokmetric/oauth/connectors", () => ({
  getAuthorizedTikTokCredential: async () => ({ accessToken: "fixture-not-a-token" }),
}));

vi.mock("@/lib/tokmetric/publishing/gates", () => ({
  enforceTokMetricPublishingGate: () => ({ mode: "sandbox" }),
}));

vi.mock("@/lib/tokmetric/publishing/tiktok", () => ({
  initializeTikTokDirectPost: mock.initialize,
  queryTikTokCreatorInfo: async () => ({
    privacyLevelOptions: ["SELF_ONLY"], maxVideoPostDurationSec: 60, commentDisabled: mock.commentDisabled,
  }),
}));

import { POST } from "@/app/api/tokmetric/publishing/init/route";

const origin = "https://tokmetric.test";
function request(title = "Approved caption") {
  return new NextRequest(origin + "/api/tokmetric/publishing/init", {
    method: "POST",
    headers: { origin, "content-type": "application/json", "idempotency-key": "single-claim" },
    body: JSON.stringify({
      workspaceId: "workspace", contentId: "content", mediaAssetId: "asset", connectorId: "connector",
      title, privacyLevel: "SELF_ONLY", disableComment: false, disableDuet: false, disableStitch: false,
      brandContentToggle: false, brandOrganicToggle: false, isAigc: false, source: "FILE_UPLOAD",
      file: { name: "video.mp4", mimeType: "video/mp4", size: 16_000, checksumSha256: mock.checksum },
      consentToUpload: true, rightsConfirmed: true, musicRightsConfirmed: true, processingNoticeAccepted: true,
    }),
  });
}

describe("TokMetric publish initialization route with a fake provider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mock.actor = "actor-a";
    mock.approvalId = "approval-1";
    mock.approvalState = "APPROVED";
    mock.expiry = null;
    mock.commentDisabled = false;
    mock.update.mockReset();
    mock.audit.mockReset();
    let stored: unknown;
    mock.create.mockImplementation(async ({ data }) => {
      if (stored) {
        throw new Prisma.PrismaClientKnownRequestError("duplicate workspace key", {
          code: "P2002", clientVersion: "test", meta: { target: ["workspaceId", "idempotencyKey"] },
        });
      }
      stored = { ...data, attempts: [data.attempts.create] };
      return { id: "job" };
    });
    mock.findUnique.mockImplementation(async () => stored);
    mock.initialize.mockResolvedValue({ publishId: "mock-id" });
  });

  it("starts TikTok at most once when two requests reuse one key", async () => {
    const responses = await Promise.all([POST(request()), POST(request())]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    const conflict = responses.find((response) => response.status === 409);
    expect(await conflict?.json()).toMatchObject({ error: { code: "PUBLISH_ALREADY_INITIALIZED" } });
    expect(mock.initialize).toHaveBeenCalledTimes(1);
    expect(mock.create.mock.calls[0][0].data.attempts.create.safeMetadata).toMatchObject({
      event: "publish_init_claimed", requestHash: expect.any(String),
      approvalId: "approval-1", confirmationPolicy: "tiktok-direct-post-intent-v1",
      confirmationHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
  });

  it("keeps a durable uncertain state and does not resend when TikTok times out", async () => {
    mock.initialize.mockRejectedValueOnce(new Error("network timeout"));
    const original = await POST(request());
    expect(original.status).toBe(502);
    expect(await original.json()).toMatchObject({ error: { code: "PUBLISH_INITIALIZATION_UNCONFIRMED" } });
    expect(mock.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ externalState: "UNKNOWN" }),
    }));
    expect(mock.update).not.toHaveBeenCalled();
    expect((await POST(request())).status).toBe(409);
    expect(mock.initialize).toHaveBeenCalledTimes(1);
  });

  it("does not overwrite the TikTok receipt if audit logging fails after acceptance", async () => {
    mock.audit.mockRejectedValueOnce(new Error("audit not saved"));
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ error: { code: "PUBLISH_INITIALIZATION_UNCONFIRMED" } });
    expect(mock.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: "job" },
      data: { externalRequestId: "mock-id", externalState: "UPLOAD_INITIALIZED", internalState: "RUNNING" },
    });
    expect((await POST(request())).status).toBe(409);
    expect(mock.initialize).toHaveBeenCalledTimes(1);
  });

  it("does not resend when the provider accepted but the receipt write failed", async () => {
    mock.update.mockRejectedValueOnce(new Error("write result unknown"));
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ error: { code: "PUBLISH_INITIALIZATION_UNCONFIRMED" } });
    expect(mock.update).toHaveBeenCalledTimes(1);
    expect(mock.audit).not.toHaveBeenCalled();
    expect((await POST(request())).status).toBe(409);
    expect(mock.initialize).toHaveBeenCalledTimes(1);
  });

  it("rejects a changed caption or actor without another provider call", async () => {
    expect((await POST(request())).status).toBe(201);
    for (const response of [await POST(request("Different")), await (async () => {
      mock.actor = "actor-b";
      return await POST(request());
    })()]) {
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ error: { code: "IDEMPOTENCY_CONFLICT" } });
    }
    expect(mock.initialize).toHaveBeenCalledTimes(1);
  });

  it("does not silently change creator settings or reserve a job without fresh confirmation", async () => {
    mock.commentDisabled = true;
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "TIKTOK_CREATOR_SETTINGS_CHANGED" } });
    expect(mock.create).not.toHaveBeenCalled();
    expect(mock.initialize).not.toHaveBeenCalled();
  });

  it("rejects expired approval evidence before provider initialization", async () => {
    mock.expiry = new Date(0);
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "APPROVAL_EVIDENCE_INVALID" } });
    expect(mock.create).not.toHaveBeenCalled();
    expect(mock.initialize).not.toHaveBeenCalled();
  });

  it("refuses to reuse a claim for a different approval even with identical post settings", async () => {
    expect((await POST(request())).status).toBe(201);
    mock.approvalId = "approval-2";
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "IDEMPOTENCY_CONFLICT" } });
    expect(mock.initialize).toHaveBeenCalledTimes(1);
  });


  it("keeps older reservations duplicate-blocked without rewriting their evidence", async () => {
    expect((await POST(request())).status).toBe(201);
    const data = mock.create.mock.calls[0][0].data;
    const { event, requestHash } = data.attempts.create.safeMetadata;
    mock.findUnique.mockResolvedValueOnce({ ...data, attempts: [{ safeMetadata: { event, requestHash } }] });
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "PUBLISH_ALREADY_INITIALIZED" } });
    expect(mock.initialize).toHaveBeenCalledTimes(1);
    expect(mock.update).toHaveBeenCalledTimes(1);
  });


  it("does not reuse an earlier approval when the latest request is not approved", async () => {
    mock.approvalState = "APPROVAL_REQUIRED";
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "APPROVAL_EVIDENCE_INVALID" } });
    expect(mock.create).not.toHaveBeenCalled();
    expect(mock.initialize).not.toHaveBeenCalled();
  });

});
