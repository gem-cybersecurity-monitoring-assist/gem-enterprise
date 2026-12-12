import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  create: vi.fn(), update: vi.fn(), sendMail: vi.fn(), audit: vi.fn(),
  gateway: vi.fn(() => true),
}));
vi.mock("@/lib/db", () => ({ db: { supportBooking: { create: mocks.create, update: mocks.update } } }));
vi.mock("@/lib/auth", () => ({ getSession: vi.fn(async () => null) }));
vi.mock("@/lib/audit", () => ({ emitAuditLog: mocks.audit }));
vi.mock("@/lib/api/rate-limit", () => ({ rateLimit: vi.fn(async () => ({ ok: true })), rateLimitedResponse: vi.fn() }));
vi.mock("@/lib/mail/send", () => ({ sendMail: mocks.sendMail }));
vi.mock("@/lib/supabase-gateway", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/supabase-gateway")>(),
  shouldUseSupabaseGateway: mocks.gateway,
}));
import { POST } from "@/app/api/contact/route";

const request = (website = "") => new NextRequest("https://example.test/api/contact", {
  method: "POST", body: JSON.stringify({ name: "Fixture User", email: "fixture@example.test", message: "Synthetic contact request", website }),
});
const receipt = { ok: true, accepted: true, submissionId: "00000000-0000-4000-8000-000000000001", ticketId: null, persistence: "supabase_gateway", notificationDelivery: "not_configured" };
const fetchMock = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  mocks.gateway.mockReturnValue(true);
  vi.stubEnv("GEM_SUPABASE_GATEWAY_BASE_URL", "https://fixture.invalid");
  vi.stubEnv("GEM_SUPABASE_GATEWAY_ANON_KEY", "synthetic-key");
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("contact persistence evidence", () => {
  it.each([
    { ok: true }, { ...receipt, accepted: false }, { ...receipt, submissionId: undefined },
    { ...receipt, submissionId: "  " }, { ...receipt, submissionId: 7 },
    { ...receipt, persistence: "other" }, { ok: true, accepted: true, suppressed: true },
  ])("rejects an unproven gateway receipt: %j", async (body) => {
    fetchMock.mockResolvedValueOnce(Response.json(body));
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false });
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });
  it("returns the persisted receipt even when notification is not configured", async () => {
    fetchMock.mockResolvedValueOnce(Response.json(receipt));
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, submissionId: receipt.submissionId, notificationDelivery: "not_configured" });
  });
  it("does not invoke storage or mail for a honeypot", async () => {
    expect(await (await POST(request("bot"))).json()).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("fails closed when the direct persistence write rejects", async () => {
    mocks.gateway.mockReturnValue(false);
    mocks.create.mockRejectedValueOnce(new Error("synthetic storage failure"));
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false });
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });
});
