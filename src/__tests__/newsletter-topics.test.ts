import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { parseNewsletterTopics } from "@/lib/newsletter/topics";

const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  query: vi.fn(),
  fetch: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: { $executeRaw: mocks.execute, $queryRaw: mocks.query } }));
vi.mock("@/lib/api/rate-limit", () => ({ rateLimit: async () => ({ ok: true }), rateLimitedResponse: vi.fn() }));
import { POST as catalog } from "@/app/api/newsletter/topics/catalog/route";
import { POST as subscribe } from "@/app/api/newsletter/topics/route";
import { GET as confirmLanding, POST as confirm } from "@/app/api/newsletter/topics/confirm/route";

const base = "https://www.gemcybersecurityassist.com";
const token = "a".repeat(43);
const request = (body: unknown) => new NextRequest(base + "/api/newsletter/topics", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});
const form = () => new NextRequest(base + "/api/newsletter/topics/confirm", {
  method: "POST", body: new URLSearchParams({ token }),
});

beforeEach(() => {
  vi.resetAllMocks(); vi.stubEnv("GEM_TODAY_TOPIC_SIGNUP_ENABLED", "1");
  vi.stubEnv("GEM_TODAY_TOPIC_UNSUBSCRIBE_ENABLED", "1");
  vi.stubEnv("GEM_TODAY_GENERAL_OPEN_TOPICS", "business-security,navigator,atr-property,financial-shield,gem-enterprise");
  vi.stubEnv("GEM_TODAY_CONFIRMATION_RESEND_API_KEY", "test-fake-key");
  vi.stubEnv("NEWSLETTER_PRIVACY_SALT", "synthetic-test-salt-only-do-not-use");
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.query.mockResolvedValue([{reserved: true}]);
  mocks.execute.mockResolvedValue(1);
  mocks.fetch.mockResolvedValue(Response.json({id: "fake-receipt"}));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe("topic-aware opt-in", () => {
  it("leaves all topic endpoints disabled without the explicit feature flag", async () => {
    vi.stubEnv("GEM_TODAY_TOPIC_SIGNUP_ENABLED", "");
    expect((await subscribe(request({ email: "example@example.test", consent: true, topics: ["navigator"] }))).status).toBe(404);
    expect(confirmLanding(new NextRequest(base + "/api/newsletter/topics/confirm?token=" + token)).status).toBe(404);
    expect((await confirm(form())).status).toBe(404);
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("rejects unknown, empty, invalid and duplicate scopes", () => {
    for (const bad of [null, [], ["constructor"], ["all"], [2], ["navigator", "navigator"]]) expect(parseNewsletterTopics(bad)).toBeNull();
    expect(parseNewsletterTopics(["navigator", "business-security"])).toEqual(["business-security", "navigator"]);
  });
  it("opens Business Security independently and rejects mixed consent that includes a held topic", async () => {
    vi.stubEnv("GEM_TODAY_GENERAL_OPEN_TOPICS", "business-security");
    vi.stubEnv("GEM_CATALOG_NEWSLETTER_ENABLED", "");
    const choose = (topics: string[]) => request({email:"example@example.test",consent:true,topics});
    expect((await catalog(choose(["catalog-preflight"]))).status).toBe(404);
    expect((await subscribe(choose(["business-security","atr-property"]))).status).toBe(400);
    expect((await subscribe(choose(["catalog-preflight"]))).status).toBe(400);
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect((await subscribe(choose(["business-security"]))).status).toBe(200);
    expect(mocks.execute.mock.calls[0]).toContainEqual(["business-security"]);
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body).text).not.toContain("ATR Property");
  });
  it("keeps general signup dark with missing, duplicate, or invalid config and when unsubscribe is off", async () => {
    const r=()=>request({email:"example@example.test",consent:true,topics:["navigator"]});
    for(const config of ["","navigator,navigator","navigator,unknown","navigator,catalog-preflight"]) {
      vi.stubEnv("GEM_TODAY_GENERAL_OPEN_TOPICS",config);
      expect((await subscribe(r())).status).toBe(404);
    }
    vi.stubEnv("GEM_TODAY_GENERAL_OPEN_TOPICS","navigator");
    vi.stubEnv("GEM_TODAY_TOPIC_UNSUBSCRIBE_ENABLED","");
    expect((await subscribe(r())).status).toBe(404);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("does not send or persist absent explicit consent and scope", async () => {
    for (const invalid of [{ consent: false, topics: ["navigator"] }, { consent: true, topics: [] }]) {
      const res = await subscribe(request({ email: "example@example.test", ...invalid }));
      expect(res.status).toBe(400);
    }
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("persists pending scope and describes only those topics in confirmation", async () => {
    const res = await subscribe(request({ email: " Example@Example.test ", consent: true, topics: ["navigator"] }));
    expect(res.status).toBe(200);
    expect(mocks.execute).toHaveBeenCalledTimes(1);
    expect(mocks.execute.mock.calls[0]).toContainEqual(["navigator"]);
    const [url, options] = mocks.fetch.mock.calls[0];
    const posted = JSON.parse(options.body);
    expect(url).toBe("https://api.resend.com/emails");
    expect(posted.from).toBe("GEM Today <updates@news.gemcybersecurityassist.com>");
    expect(posted.to).toEqual(["example@example.test"]);
    expect(options.headers["Idempotency-Key"]).toMatch(/^gem-today-confirm\/[a-f0-9]{64}$/);
    expect(posted.text).toMatch(/Navigator\b/);
    expect(posted.text).not.toMatch(/Financial Shield/);
    expect(posted.html).toContain("GEM CYBERSECURITY &amp; MONITORING ASSIST");
    expect(posted.html).toContain("Review and confirm topics");
    expect(posted.html).toContain(base + "/api/newsletter/topics/confirm?token=");
    expect(posted.html).toMatch(/Navigator\b/);
    expect(posted.html).not.toMatch(/Financial Shield|<img|<script|example@example.test/);
    expect(posted.html.match(/<a /g)).toHaveLength(1);
    expect(mocks.query).toHaveBeenCalledTimes(1);
    expect(mocks.query.mock.calls[0][0].join("")).toContain("reserve_newsletter_topic_confirmation");
    expect(mocks.query.mock.calls[0][1]).toMatch(/^[a-f0-9]{64}$/);
  });
  it("cleans up a skipped transactional delivery", async () => {
    mocks.fetch.mockResolvedValueOnce(new Response(null, {status: 422}));
    const res = await subscribe(request({ email: "example@example.test", consent: true, topics: ["financial-shield"] }));
    expect(res.status).toBe(503);
    expect(mocks.execute).toHaveBeenCalledTimes(2);
    expect(mocks.execute.mock.calls[1][0].join("")).toMatch(/DELETE FROM newsletter_topic_confirmations/);
  });
  it("does not contact Resend or store a token when the transport key is unset", async () => {
    vi.stubEnv("GEM_TODAY_CONFIRMATION_RESEND_API_KEY", "");
    expect((await subscribe(request({ email: "example@example.test", consent: true, topics: ["navigator"] }))).status).toBe(503);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("does not send or persist when the recipient or the app confirmation quota is exhausted", async () => {
    mocks.query.mockResolvedValueOnce([{reserved: false}]);
    expect((await subscribe(request({ email: "example@example.test", consent: true, topics: ["navigator"] }))).status).toBe(200);
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("fails closed when the privacy salt is unavailable", async () => {
    vi.stubEnv("NEWSLETTER_PRIVACY_SALT", "");
    expect((await subscribe(request({ email: "example@example.test", consent: true, topics: ["navigator"] }))).status).toBe(503);
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("retains the pending token and never retries uncertain transport", async () => {
    mocks.fetch.mockRejectedValueOnce(new Error("mock timeout"));
    const response = await subscribe(request({ email: "example@example.test", consent: true, topics: ["navigator"] }));
    expect(response.status).toBe(202);
    expect((await response.json()).state).toBe("delivery_uncertain");
    expect(mocks.execute).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it("does not confirm on email link GET, and POST is single-use at the database boundary", async () => {
    const resp = confirmLanding(new NextRequest(base + "/api/newsletter/topics/confirm?token=" + token));
    expect(resp.status).toBe(200); expect(resp.headers.get("referrer-policy")).toBe("no-referrer");
    expect(await resp.text()).toContain('method="post"');
    expect(mocks.query).not.toHaveBeenCalled();
    mocks.query.mockResolvedValueOnce([{ consumed: true }]).mockResolvedValueOnce([{ consumed: false }]);
    expect((await confirm(form())).headers.get("location")).toContain("topic_confirmation=recorded");
    expect((await confirm(form())).headers.get("location")).toContain("topic_confirmation=invalid");
    const query = mocks.query.mock.calls[0][0].join("");
    expect(query).toMatch(/DELETE[\s\S]*expires_at > NOW\(\)/);
    expect(query).toMatch(/status = 'unsubscribed'/);
    expect(query).toMatch(/ON CONFLICT \(email, topic\) DO NOTHING/);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
