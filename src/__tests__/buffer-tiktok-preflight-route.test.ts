import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  database: vi.fn(),
  member: vi.fn(),
  preflight: vi.fn(),
}));
vi.mock("@/lib/social-media/connector-authority", () => ({
  requireSocialConnectorSession: mocks.session,
  requireSocialConnectorWorkspace: mocks.member,
  tokMetricConnectorDatabase: mocks.database,
}));
vi.mock("@/lib/social-media/providers/buffer/tiktok-preflight", () => ({
  preflightBufferTikTok: mocks.preflight,
}));

import { POST } from "@/app/api/tokmetric/publishing/buffer-preflight/route";

const origin = "https://gem.example";
const db = { tag: "scoped-fixture" };
const actor = { userId: "u", authSource: "supabase_gateway" };
const allowed = { status: "active", role: { permissions: [{ action: "publish", scope: "content" }] } };
function req(body: unknown = { workspaceId: "approved" }, from = origin) {
  return new NextRequest(origin + "/api/tokmetric/publishing/buffer-preflight", {
    method: "POST", headers: { origin: from, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

describe("TokMetric Buffer preflight route", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue(actor);
    mocks.database.mockReturnValue(db);
    mocks.member.mockResolvedValue(allowed);
    mocks.preflight.mockResolvedValue({ status: "channel_verified", publishingEnabled: false });
    vi.stubEnv("TOKMETRIC_BUFFER_PREFLIGHT_ENABLED", "true");
    vi.stubEnv("TOKMETRIC_BUFFER_WORKSPACE_ID", "approved");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("uses scope-bound membership and sends no credential or publish entitlement in the response", async () => {
    const response = await POST(req());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ data: { status: "channel_verified", publishingEnabled: false } });
    expect(mocks.member).toHaveBeenCalledWith("approved", actor, db);
    expect(mocks.preflight).toHaveBeenCalledTimes(1);
  });

  it("rejects foreign origins before auth and rejects a caller-supplied channel", async () => {
    expect((await POST(req(undefined, "https://outside.example"))).status).toBe(403);
    expect(mocks.session).not.toHaveBeenCalled();
    expect((await POST(req({ workspaceId: "approved", channelId: "elsewhere" }))).status).toBe(400);
    expect(mocks.preflight).not.toHaveBeenCalled();
  });

  it("does not touch the provider without a scoped database", async () => {
    mocks.database.mockReturnValueOnce(undefined);
    expect((await POST(req())).status).toBe(503);
    expect(mocks.member).not.toHaveBeenCalled();
    expect(mocks.preflight).not.toHaveBeenCalled();
  });

  it("blocks inactive members, implicit admins and roles without publish permission", async () => {
    for (const member of [null, { ...allowed, status: "inactive" }, { ...allowed, role: { permissions: [] } }]) {
      mocks.member.mockResolvedValueOnce(member);
      expect((await POST(req())).status).toBe(403);
    }
    expect(mocks.preflight).not.toHaveBeenCalled();
  });

  it("never calls Buffer for another workspace or when disabled", async () => {
    expect(await (await POST(req({ workspaceId: "other" }))).json()).toMatchObject({
      data: { reason: "not_configured", publishingEnabled: false },
    });
    vi.stubEnv("TOKMETRIC_BUFFER_PREFLIGHT_ENABLED", "false");
    expect(await (await POST(req())).json()).toMatchObject({ data: { reason: "not_configured" } });
    expect(mocks.preflight).not.toHaveBeenCalled();
  });
});
