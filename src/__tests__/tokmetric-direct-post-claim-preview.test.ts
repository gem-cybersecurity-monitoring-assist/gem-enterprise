import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  session: vi.fn(), database: vi.fn(), membership: vi.fn(), raw: vi.fn(),
}));
vi.mock("@/lib/social-media/connector-authority", () => ({
  requireSocialConnectorSession: mock.session,
  tokMetricConnectorDatabase: mock.database,
  requireSocialConnectorWorkspace: mock.membership,
}));

import { POST } from "@/app/api/tokmetric/publishing/claim-preview/route";

const origin = "https://preview.example.test";
const fixture = {
  workspaceId: "fixture-workspace", connectorId: "connector", contentId: "content",
  versionId: "version", approvalId: "approval", assetId: "asset",
  checksum: "a".repeat(64), objectHash: "b".repeat(64),
};
const session = { userId: "fixture-actor", authSource: "supabase_gateway", sessionVersion: 3 };
function request(change = {}, requestOrigin = origin) {
  return new NextRequest(origin + "/api/tokmetric/publishing/claim-preview", {
    method: "POST", headers: { origin: requestOrigin, "content-type": "application/json" },
    body: JSON.stringify({ ...fixture, ...change }),
  });
}

describe("native TokMetric claim preview", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_ENABLED", "true");
    vi.stubEnv("TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_WORKSPACE_ID", fixture.workspaceId);
    vi.stubEnv("TOKMETRIC_LIVE_PUBLISHING_ENABLED", "false");
    vi.stubEnv("TOKMETRIC_SANDBOX_PUBLISHING_ENABLED", "false");
    mock.session.mockResolvedValue(session);
    mock.database.mockReturnValue({ $queryRaw: mock.raw });
    mock.membership.mockResolvedValue({ role: { permissions: [{ action: "publish", scope: "content" }] } });
    mock.raw.mockResolvedValue([{ publishLocked: true }]);
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["VERCEL_ENV", "production"],
    ["TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_ENABLED", "false"],
    ["TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_WORKSPACE_ID", ""],
    ["TOKMETRIC_LIVE_PUBLISHING_ENABLED", "true"],
    ["TOKMETRIC_SANDBOX_PUBLISHING_ENABLED", "true"],
  ])("stays unavailable with %s=%s before auth or reads", async (key, value) => {
    vi.stubEnv(key, value);
    expect((await POST(request())).status).toBe(404);
    expect(mock.session).not.toHaveBeenCalled();
    expect(mock.raw).not.toHaveBeenCalled();
  });
  it("rejects a different origin", async () => {
    expect((await POST(request({}, "https://other.example.test"))).status).toBe(403);
    expect(mock.session).not.toHaveBeenCalled();
  });
  it("rejects an unpinned workspace without reading approval data", async () => {
    expect((await POST(request({ workspaceId: "other" }))).status).toBe(403);
    expect(mock.raw).not.toHaveBeenCalled();
  });
  it("rejects missing scoped database instead of using a default connection", async () => {
    mock.database.mockReturnValue(undefined);
    expect((await POST(request())).status).toBe(503);
    expect(mock.membership).not.toHaveBeenCalled();
    expect(mock.raw).not.toHaveBeenCalled();
  });
  it("requires an explicit workspace publish permission", async () => {
    mock.membership.mockResolvedValue({ role: { permissions: [] } });
    expect((await POST(request())).status).toBe(403);
    expect(mock.raw).not.toHaveBeenCalled();
  });
  it("does not accept actor identity from the request", async () => {
    expect((await POST(request({ actorId: "ignored" }))).status).toBe(400);
    expect(mock.raw).not.toHaveBeenCalled();
  });
  it("checks exact workspace, session, approval and media without creating a job", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ data: {
      evidenceMatched: true, workspacePublishLocked: true, reserved: false, uploaded: false, published: false,
    } });
    const [template, ...params] = mock.raw.mock.calls[0];
    const sql = (template as string[]).join("?");
    expect(sql).toContain('FROM public.tokmetric_workspaces');
    expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|CALL)\b/i);
    expect(params).toEqual([
      session.userId, session.sessionVersion, fixture.connectorId, fixture.contentId,
      fixture.versionId, fixture.objectHash, fixture.approvalId, fixture.assetId,
      fixture.checksum, fixture.workspaceId,
    ]);
    expect(mock.raw).toHaveBeenCalledTimes(1);
  });
  it("does not return approval detail when the exact proof does not match", async () => {
    mock.raw.mockResolvedValue([]);
    const response = await POST(request());
    expect(await response.json()).toMatchObject({ data: {
      evidenceMatched: false, workspacePublishLocked: null, reserved: false, uploaded: false, published: false,
    } });
  });
});
