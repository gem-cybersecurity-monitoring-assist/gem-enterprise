import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ config: vi.fn(), session: vi.fn(), scoped: vi.fn(), prepare: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getSessionFromRequest: mock.session }));
vi.mock("@/lib/social-media/connector-authority", () => ({ tokMetricConnectorDatabase: mock.scoped }));
vi.mock("@/lib/social-media/providers/buffer/tiktok-post-review", async original => ({
  ...await original<typeof import("@/lib/social-media/providers/buffer/tiktok-post-review")>(),
  getBufferPostReviewConfig: mock.config, prepareBufferPostReview: mock.prepare,
}));
import { POST } from "@/app/api/tokmetric/publishing/buffer-post-review/route";
const origin = "https://gem.example";
const candidate = {
  contentId: "content", contentVersionId: "version", mediaAssetId: "asset",
  sha256: "a".repeat(64), dueAt: "2030-01-02T13:25:00.000Z",
};
function request(body: unknown = candidate, from = origin) {
  return new NextRequest(origin + "/api/tokmetric/publishing/buffer-post-review", {
    method: "POST", headers: { origin: from, "content-type": "application/json" }, body: JSON.stringify(body),
  });
}

describe("Buffer TikTok review API", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mock.config.mockReturnValue({ workspaceId: "pinned", organizationId: "org", channelId: "ch", serviceId: "account", handle: "@approved.account" });
    mock.session.mockResolvedValue({ userId: "owner", sessionVersion: 3 });
    mock.scoped.mockReturnValue({ scoped: true });
    mock.prepare.mockResolvedValue({ status: "preview_only", approved: false, scheduled: false });
  });

  it("rejects foreign origin and disabled preview before authenticating", async () => {
    expect((await POST(request(candidate, "https://foreign.example"))).status).toBe(403);
    mock.config.mockReturnValueOnce(null);
    expect((await POST(request())).status).toBe(404);
    expect(mock.session).not.toHaveBeenCalled();
  });

  it("rejects missing session authority and never falls back to another database", async () => {
    mock.session.mockResolvedValueOnce(null);
    expect((await POST(request())).status).toBe(401);
    mock.scoped.mockReturnValueOnce(undefined);
    expect((await POST(request())).status).toBe(503);
    expect(mock.prepare).not.toHaveBeenCalled();
  });

  it("returns the scoped review only, without authorizing or scheduling a post", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ data: { status: "preview_only", approved: false, scheduled: false } });
    expect(mock.prepare).toHaveBeenCalledWith({ scoped: true }, expect.objectContaining({
      workspaceId: "pinned", actor: { userId: "owner", sessionVersion: 3 },
    }), candidate);
  });
});
