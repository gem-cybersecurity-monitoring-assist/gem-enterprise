
import { NextRequest } from "next/server";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({
  query: vi.fn(), verify: vi.fn(), send: vi.fn(), close: vi.fn(), audit: vi.fn(),
  users: vi.fn(), allowed: vi.fn(), recheck: vi.fn(),
  find: vi.fn(), claim: vi.fn(), update: vi.fn(), create: vi.fn(), smtp: vi.fn(),
}));
vi.mock("@/lib/db", () => {
  const db = {
    $queryRaw: f.query, user: { findMany: f.users },
    emailCampaign: { findUnique: f.find, create: f.create, updateMany: f.claim, update: f.update },
    auditLog: { create: f.audit }, $transaction: async (cb: (tx: unknown) => unknown) => cb(db),
  };
  return { db };
});
vi.mock("@/lib/audit", () => ({ emitAuditLog: async () => {} }));
vi.mock("@/lib/api/auth-helpers", () => ({
  requireAdmin: async () => ({ ok: true, session: { userId: "fixture" } }),
  getRequestContext: () => ({ ipAddress: "", userAgent: "fixture" }),
  badRequest: (error: string) => Response.json({ error }, { status: 400 }),
  serverError: (error: string) => Response.json({ error }, { status: 500 }),
}));
vi.mock("@/lib/mail/send", () => ({
  createMailTransport: f.smtp, getMailDeliveryReadiness: () => ({ configured: true }),
}));
vi.mock("@/lib/communications/governance", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/communications/governance")>(),
  listAllowedMarketingEmails: f.allowed, isMarketingEmailAllowed: f.recheck,
}));
vi.mock("@/lib/email/campaignDeliveryLedger", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/email/campaignDeliveryLedger")>(),
  loadCampaignDeliveryLedger: async () => ({ confirmedRecipientHashes: [] }),
}));

import { POST as create } from "@/app/api/admin/campaigns/route";
import { POST as send } from "@/app/api/admin/campaigns/[id]/send/route";
import { listGemNewsletterRecipients } from "@/lib/newsletter/audience";
import { NEWSLETTER_CONSENT_VERSION, NEWSLETTER_SOURCE } from "@/lib/newsletter/subscription";

const base = "https://www.gemcybersecurityassist.com";
const confirmed = "confirmed@example.test";
const blocked = "opted-out@example.test";
const campaign = { id: "fixture", status: "DRAFT", audience: "GEM_NEWSLETTER", subject: "Fixture subject", body: "Fixture body", updatedAt: new Date(0) };
const draft = (other = {}) => new NextRequest(base + "/api/admin/campaigns", {
  method: "POST", body: JSON.stringify({ title: "Test", subject: "Test", body: "Test", ...other }),
});
const sendCampaign = () => send(new NextRequest(base + "/api/admin/campaigns/fixture/send", { method: "POST" }), {
  params: Promise.resolve({ id: "fixture" }),
});
describe("GEM newsletter delivery", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    const config = { VERCEL_ENV: "production", COMMUNICATION_GOVERNANCE_ENABLED: "true",
      GEM_NEWSLETTER_DELIVERY_ENABLED: "false", GEM_NEWSLETTER_MAX_RECIPIENTS_PER_RUN: "5",
      SMTP_HOST: "smtp.invalid", GEM_MARKETING_POSTAL_ADDRESS: "Fixture postal address",
      GEM_MARKETING_REPLY_TO: "reply@example.test", COMMUNICATION_UNSUBSCRIBE_SECRET: "test-fixture-no-live-key-".repeat(2) };
    for(const [key,value] of Object.entries(config))vi.stubEnv(key,value);
    f.find.mockResolvedValue(campaign);
    f.claim.mockResolvedValue({ count: 1 });
    f.audit.mockResolvedValue({});
    f.update.mockResolvedValue({ ...campaign, status: "SENT" });
    f.smtp.mockReturnValue({ verify: f.verify, sendMail: f.send, close: f.close });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("keeps existing audiences unchanged and only saves GEM newsletter drafts", async () => {
    f.create.mockResolvedValue({});
    expect((await create(draft())).status).toBe(201);
    expect(f.create).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ audience: "VERIFIED_USERS" }) }));
    expect((await create(draft({ audience: "GEM_NEWSLETTER" }))).status).toBe(201);
    expect(f.create).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ audience: "GEM_NEWSLETTER", status: "DRAFT" }) }));
    expect((await create(draft({ audience: "GEM_NEWSLETTER", scheduledAt: "2026-12-31T10:00:00Z" }))).status).toBe(400);
    expect((await create(draft({ audience: "ALLIANCE" }))).status).toBe(400);
    expect(f.create).toHaveBeenCalledTimes(2);
  });
  it("requires explicit newsletter rollout before loading the audience", async () => {
    const r=await sendCampaign();
    expect(r.status).toBe(503);
    expect((await r.json()).code).toBe("NEWSLETTER_DELIVERY_DISABLED");
    expect(f.query).not.toHaveBeenCalled();
    expect(f.smtp).not.toHaveBeenCalled();
  });
  it("scopes recipient lookup to current confirmation and suppression", async () => {
    f.query.mockResolvedValueOnce([]);
    await listGemNewsletterRecipients();
    const [sql, source, consent] = f.query.mock.calls[0];
    expect(source).toBe(NEWSLETTER_SOURCE);
    expect(consent).toBe(NEWSLETTER_CONSENT_VERSION);
    expect(sql.join(" ")).toMatch(/'active'[\s\S]*confirmed_at" IS NOT NULL[\s\S]*unsubscribed_at" IS NULL[\s\S]*communication_preferences/);
    expect(sql.join(" ")).toContain("p.\"status\" <> 'ALLOWED'");
  });
  it("refuses an audience over the pilot cap before opening SMTP", async () => {
    vi.stubEnv("GEM_NEWSLETTER_DELIVERY_ENABLED", "true");
    vi.stubEnv("GEM_NEWSLETTER_MAX_RECIPIENTS_PER_RUN", "1");
    f.query.mockResolvedValueOnce([{ email: confirmed }, { email: blocked }]);
    const r=await sendCampaign();
    expect(r.status).toBe(409);
    expect((await r.json()).code).toBe("NEWSLETTER_PILOT_LIMIT_EXCEEDED");
    expect(f.smtp).not.toHaveBeenCalled();
    expect(f.claim).not.toHaveBeenCalled();
  });
  it("checks opt-outs immediately before send and does not require a user account", async () => {
    vi.stubEnv("GEM_NEWSLETTER_DELIVERY_ENABLED", "true");
    f.query.mockResolvedValueOnce([{ email: confirmed }, { email: blocked }])
      .mockResolvedValueOnce([{ email: confirmed }]).mockResolvedValueOnce([]);
    f.send.mockResolvedValueOnce({ accepted: [confirmed] });
    const r=await sendCampaign();
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ sentCount: 1, skippedBlockedCount: 1 });
    expect(f.smtp).toHaveBeenCalledWith(true);
    expect(f.users).not.toHaveBeenCalled();
    expect(f.allowed).not.toHaveBeenCalled();
    expect(f.query.mock.calls[2][1]).toBe(blocked);
    expect(f.send).toHaveBeenCalledTimes(1);
    expect(f.send).toHaveBeenCalledWith(expect.objectContaining({
      to: confirmed, headers: expect.objectContaining({ "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }),
      text: expect.stringContaining("Mailing address: Fixture postal address"),
    }));
    expect(f.close).toHaveBeenCalledOnce();
  });
  it("leaves an unconfirmed SMTP result for reconciliation instead of blind retry", async () => {
    vi.stubEnv("GEM_NEWSLETTER_DELIVERY_ENABLED", "true");
    f.query.mockResolvedValue([{ email: confirmed }]);
    f.send.mockResolvedValue({ accepted: [] });
    const r=await sendCampaign();
    expect(r.status).toBe(502);
    expect(await r.json()).toMatchObject({ code: "CAMPAIGN_DELIVERY_RECONCILIATION_REQUIRED", sentCount: 0 });
    expect(f.update).not.toHaveBeenCalled();
    expect(f.close).toHaveBeenCalledOnce();
  });
});
