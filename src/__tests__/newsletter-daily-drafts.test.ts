import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { dailyDraftPlan, selectDailyDraft } from "@/lib/newsletter/daily-drafts";

const fakes = vi.hoisted(() => ({
  signIn: vi.fn(), transaction: vi.fn(), find: vi.fn(), claim: vi.fn(), create: vi.fn(), save: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: {
  $transaction: fakes.transaction,
  newsletterDraftPlan: { findUnique: fakes.find, upsert: fakes.save },
}}));
vi.mock("@/lib/api/auth-helpers", () => ({
  requirePlatformOwner: fakes.signIn,
  badRequest: (error: string) => Response.json({ error }, { status: 400 }),
  serverError: () => Response.json({}, { status: 500 }),
}));
import { GET as tick } from "@/app/api/cron/newsletter-draft/route";
import { PUT as savePlan } from "@/app/api/admin/campaigns/daily-drafts/route";

const a = { title: "Catalog", subject: "Catalog issue", body: "A supplier CSV checklist." };
const b = { title: "Business security", subject: "Access review", body: "Check the billing inbox." };
const plan = { enabled: true, templates: [a, b], nextIndex: 0, lastDraftDay: null };
const when = new Date("2026-12-22T07:00:00.000Z");
function cron(authorization?: string) {
  return new NextRequest("https://gem.example/api/cron/newsletter-draft", { headers: authorization ? { authorization } : {} });
}
function put(payload: unknown) {
  return new NextRequest("https://gem.example/api/admin/campaigns/daily-drafts",
    { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
}

afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); vi.resetAllMocks(); });

describe("daily newsletter draft scheduling", () => {
  it("accepts one to ten custom templates, rejects empty content and delivery fields", () => {
    expect(dailyDraftPlan.safeParse({ enabled: true, templates: [a] }).success).toBe(true);
    expect(dailyDraftPlan.safeParse({ enabled: true, templates: Array(11).fill(a) }).success).toBe(false);
    expect(dailyDraftPlan.safeParse({ enabled: true, templates: [{ ...a, body: " " }] }).success).toBe(false);
    expect(dailyDraftPlan.safeParse({ enabled: true, templates: [{ ...a, status: "SCHEDULED" }] }).success).toBe(false);
  });

  it("creates at most one draft per local day and rotates without catching up missed runs", () => {
    expect(selectDailyDraft(plan, new Date("2026-12-22T06:59:59Z"))).toBeNull();
    expect(selectDailyDraft(plan, new Date("2026-12-22T23:00:00Z"))).toBeNull();
    expect(selectDailyDraft({ ...plan, enabled: false }, when)).toBeNull();
    expect(selectDailyDraft({ ...plan, lastDraftDay: "2026-12-22" }, when)).toBeNull();
    expect(selectDailyDraft({ ...plan, lastDraftDay: "2026-12-23" }, when)).toBeNull();
    expect(selectDailyDraft(plan, when)).toMatchObject({
      day: "2026-12-22", nextIndex: 1, draft: {
        id: "gem-today-daily-2026-12-22", status: "DRAFT", audience: "GEM_NEWSLETTER", subject: a.subject,
      },
    });
    const next = selectDailyDraft({ ...plan, nextIndex: 1, lastDraftDay: "2026-12-22" }, new Date("2026-12-24T07:00Z"));
    expect(next).toMatchObject({ nextIndex: 0, draft: { subject: b.subject } });
    expect(next?.draft).not.toHaveProperty("scheduledAt");
  });

  it("fails closed with no secret, bad credentials, or a disabled worker", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await tick(cron("Bearer arbitrary"))).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "local-test-secret");
    expect((await tick(cron("Bearer wrong"))).status).toBe(401);
    vi.stubEnv("GEM_NEWSLETTER_DRAFT_CRON_ENABLED", "false");
    expect(await (await tick(cron("Bearer local-test-secret"))).json()).toEqual({ status: "disabled" });
    expect(fakes.transaction).not.toHaveBeenCalled();
  });

  it("uses the revision claim before writing, and never creates a campaign on a lost claim", async () => {
    vi.useFakeTimers(); vi.setSystemTime(when);
    vi.stubEnv("CRON_SECRET", "local-test-secret");
    vi.stubEnv("GEM_NEWSLETTER_DRAFT_CRON_ENABLED", "true");
    fakes.transaction.mockImplementation((fn) => fn({
      newsletterDraftPlan: { findUnique: fakes.find, updateMany: fakes.claim },
      emailCampaign: { create: fakes.create },
    }));
    fakes.find.mockResolvedValue({ ...plan, id: "gem-today", revision: 8, updatedBy: "owner" });
    fakes.claim.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    expect((await tick(cron("Bearer local-test-secret"))).status).toBe(409);
    expect(fakes.create).not.toHaveBeenCalled();
    expect(await (await tick(cron("Bearer local-test-secret"))).json()).toEqual({ status: "created" });
    expect(fakes.claim).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "gem-today", revision: 8 } }));
    expect(fakes.create).toHaveBeenCalledExactlyOnceWith({ data: expect.objectContaining({
      status: "DRAFT", audience: "GEM_NEWSLETTER", createdBy: "owner",
    }) });
  });

  it("only lets the platform owner save plans and never resets the already-created day", async () => {
    const data = { enabled: true, templates: [a] };
    fakes.signIn.mockResolvedValueOnce({ ok: false, response: Response.json({}, { status: 403 }) });
    expect((await savePlan(put(data))).status).toBe(403);
    expect(fakes.save).not.toHaveBeenCalled();
    fakes.signIn.mockResolvedValue({ ok: true, session: { userId: "owner" } });
    expect((await savePlan(put({ ...data, recipients: ["someone@example.test"] }))).status).toBe(400);
    fakes.save.mockResolvedValue(data);
    expect((await savePlan(put(data))).status).toBe(200);
    expect(fakes.save.mock.calls[0][0].update).not.toHaveProperty("lastDraftDay");
  });
});
