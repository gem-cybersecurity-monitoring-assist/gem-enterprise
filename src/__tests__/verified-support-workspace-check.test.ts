import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionPayload } from "@/lib/auth";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(), getGatewaySessionToken: vi.fn(), workspaceGateway: vi.fn(),
  hasCorePrismaRuntimeConfig: vi.fn(), resolveWorkspaceAccess: vi.fn(),
}));
vi.mock("@/lib/api/auth-helpers", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/lib/auth", () => ({ getGatewaySessionToken: mocks.getGatewaySessionToken }));
vi.mock("@/lib/supabase-gateway", () => ({ workspaceGateway: mocks.workspaceGateway }));
vi.mock("@/lib/core-prisma-readiness", () => ({ hasCorePrismaRuntimeConfig: mocks.hasCorePrismaRuntimeConfig }));
vi.mock("@/lib/workspaceAccess", () => ({ resolveWorkspaceAccess: mocks.resolveWorkspaceAccess }));
import { readVerifiedSupportWorkspaceCount } from "@/lib/support/verified-workspace-check";

const auth: SessionPayload = { userId: "member-1", email: "synthetic@example.invalid", role: "client", kycStatus: "not_started", entitlements: [], authSource: "supabase_gateway" };
beforeEach(() => vi.resetAllMocks());

describe("private support workspace lookup", () => {
  it("uses the authenticated gateway and returns only a count", async () => {
    mocks.requireSession.mockResolvedValue({ ok: true, session: auth, accountStatus: "active" });
    mocks.getGatewaySessionToken.mockResolvedValue("synthetic-token");
    mocks.workspaceGateway.mockResolvedValue({ workspaces: [{ id: "ws-1", private: "not returned" }] });
    expect(await readVerifiedSupportWorkspaceCount(auth)).toBe(1);
    expect(mocks.workspaceGateway).toHaveBeenCalledWith("access", "synthetic-token");
    expect(mocks.resolveWorkspaceAccess).not.toHaveBeenCalled();
  });
  it("never queries another member or an inactive account", async () => {
    for (const gate of [
      { ok: false },
      { ok: true, session: { ...auth, userId: "other-member" }, accountStatus: "active" },
      { ok: true, session: auth, accountStatus: "suspended" },
    ]) {
      mocks.requireSession.mockResolvedValue(gate);
      expect(await readVerifiedSupportWorkspaceCount(auth)).toBeNull();
    }
    expect(mocks.workspaceGateway).not.toHaveBeenCalled();
    expect(mocks.resolveWorkspaceAccess).not.toHaveBeenCalled();
  });
  it("uses local authority only when configured and fails closed on read failure", async () => {
    const local = { ...auth, authSource: "local" as const };
    mocks.requireSession.mockResolvedValue({ ok: true, session: local, accountStatus: "active" });
    mocks.hasCorePrismaRuntimeConfig.mockReturnValue(false);
    expect(await readVerifiedSupportWorkspaceCount(local)).toBeNull();
    expect(mocks.resolveWorkspaceAccess).not.toHaveBeenCalled();
    mocks.hasCorePrismaRuntimeConfig.mockReturnValue(true);
    mocks.resolveWorkspaceAccess.mockResolvedValue({ workspaces: [] });
    expect(await readVerifiedSupportWorkspaceCount(local)).toBe(0);
    expect(mocks.resolveWorkspaceAccess).toHaveBeenCalledWith("member-1");
    mocks.resolveWorkspaceAccess.mockRejectedValue(new Error("unavailable"));
    expect(await readVerifiedSupportWorkspaceCount(local)).toBeNull();
  });
});
