import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({
  session: vi.fn(), db: vi.fn(), consent: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ getSessionFromRequest: f.session }));
vi.mock("@/lib/social-media/connector-authority", () => ({ tokMetricConnectorDatabase: f.db }));
vi.mock("@/lib/social-media/providers/buffer/tiktok-upload-consent", async (original) => ({
  ...await original<typeof import("@/lib/social-media/providers/buffer/tiktok-upload-consent")>(),
  recordBufferUploadConsent: f.consent,
}));
import { POST } from "@/app/api/tokmetric/publishing/buffer-upload-consent/route";
const origin = "https://gem.example";
const data = { mediaAssetId: "video", sha256: "a".repeat(64), consentToTransferThisFileToBuffer: true };
function req(body: unknown = data, from = origin) {
  return new NextRequest(origin + "/api/tokmetric/publishing/buffer-upload-consent", {
    method: "POST", headers: { origin: from, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

describe("preview-only upload consent route", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("TOKMETRIC_BUFFER_UPLOAD_CONSENT_PREVIEW_ENABLED", "true");
    vi.stubEnv("TOKMETRIC_BUFFER_UPLOAD_CONSENT_PREVIEW_WORKSPACE_ID", "pinned");
    vi.stubEnv("TOKMETRIC_BUFFER_ORGANIZATION_ID", "organization");
    vi.stubEnv("TOKMETRIC_BUFFER_UPLOAD_CONSENT_PREVIEW_HANDLE", "@approved.account");
    vi.stubEnv("TOKMETRIC_BUFFER_CONSENT_SIGNING_KEY", "a".repeat(64));
    f.session.mockResolvedValue({ userId: "owner", sessionVersion: 1, authSource: "supabase_gateway" });
    f.db.mockReturnValue({ scoped: true });
    f.consent.mockResolvedValue({ authorizationId: "grant", uploaded: false, scheduled: false });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("denies production and foreign origins before auth or storage", async () => {
    expect((await POST(req(data, "https://another.example"))).status).toBe(403);
    vi.stubEnv("VERCEL_ENV", "production");
    expect((await POST(req())).status).toBe(404);
    expect(f.session).not.toHaveBeenCalled();
    expect(f.consent).not.toHaveBeenCalled();
  });

  it("rejects a caller-supplied target and missing explicit consent", async () => {
    expect((await POST(req({ ...data, workspaceId: "elsewhere" }))).status).toBe(400);
    expect((await POST(req({ ...data, consentToTransferThisFileToBuffer: false }))).status).toBe(400);
    expect(f.consent).not.toHaveBeenCalled();
  });

  it("does not expose consent unless the exact destination label is configured", async () => {
    vi.stubEnv("TOKMETRIC_BUFFER_UPLOAD_CONSENT_PREVIEW_HANDLE", "");
    expect((await POST(req())).status).toBe(404);
    expect(f.session).not.toHaveBeenCalled();
  });

  it("does not fall back to another database", async () => {
    f.db.mockReturnValueOnce(undefined);
    expect((await POST(req())).status).toBe(503);
    expect(f.consent).not.toHaveBeenCalled();
  });

  it("passes only the pinned scope and returns a consent result, not a publishing result", async () => {
    const response = await POST(req());
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ data: { authorizationId: "grant", uploaded: false, scheduled: false } });
    expect(f.consent).toHaveBeenCalledWith({ scoped: true }, expect.objectContaining({ workspaceId: "pinned", organizationId: "organization" }), data);
  });
});
