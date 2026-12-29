import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mock = vi.hoisted(() => ({ query: vi.fn(), execute: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { $queryRaw: mock.query, $executeRaw: mock.execute } }));
import { GET, POST } from "@/app/api/newsletter/topics/unsubscribe/route";
import { deleteExpiredTopicConfirmations, hasActiveLocalTopicConsent, issueTopicUnsubscribeUrl } from "@/lib/newsletter/topic-preferences";
const endpoint = "https://gemcybersecurityassist.com/api/newsletter/topics/unsubscribe";
const token = "a".repeat(43);
const URL_WITH_TOKEN = endpoint + "?token=" + token;
const post = (url: string, values: Record<string,string>) => new NextRequest(url, { method: "POST", body: new URLSearchParams(values) });

describe("local topic preferences", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("GEM_TODAY_TOPIC_UNSUBSCRIBE_ENABLED", "");
    vi.stubEnv("GEM_TODAY_TOPIC_RETENTION_ENABLED", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("keeps issuance, public routes and cleanup off by default", async () => {
    expect(GET(new NextRequest(URL_WITH_TOKEN)).status).toBe(404);
    expect((await POST(post(URL_WITH_TOKEN, { "List-Unsubscribe": "One-Click" }))).status).toBe(404);
    expect(await issueTopicUnsubscribeUrl("test@example.test", "navigator")).toBeNull();
    expect(await deleteExpiredTopicConfirmations()).toBe(0);
    expect(mock.query).not.toHaveBeenCalled();
    expect(mock.execute).not.toHaveBeenCalled();
  });
  it("does not mutate GET or unmarked POST", async () => {
    vi.stubEnv("GEM_TODAY_TOPIC_UNSUBSCRIBE_ENABLED", "1");
    const response = GET(new NextRequest(URL_WITH_TOKEN));
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(await response.text()).toContain('method="post"');
    expect((await POST(post(URL_WITH_TOKEN, {}))).status).toBe(400);
    expect((await POST(post(URL_WITH_TOKEN, { "List-Unsubscribe": "wrong" }))).status).toBe(400);
    expect(mock.query).not.toHaveBeenCalled();
  });
  it("accepts human and mailbox actions and stores idempotent scope, not user-supplied email or topic", async () => {
    vi.stubEnv("GEM_TODAY_TOPIC_UNSUBSCRIBE_ENABLED", "1");
    mock.query.mockResolvedValue([{ valid: true }]);
    expect((await POST(post(endpoint,{token,unsubscribe:"yes",email:"wrong@example.test",topic:"other"}))).status).toBe(200);
    expect((await POST(post(URL_WITH_TOKEN,{"List-Unsubscribe":"One-Click"}))).status).toBe(204);
    expect(mock.query.mock.calls[1]).toEqual(mock.query.mock.calls[0]);
    const [[parts, hash]] = mock.query.mock.calls;
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toBe(token);
    expect(parts.join("")).toMatch(/SELECT email,topic FROM newsletter_topic_unsubscribe_tokens[\s\S]*expires_at > NOW\(\)[\s\S]*ON CONFLICT \(email,topic\) DO NOTHING[\s\S]*g.email = l.email AND g.topic = l.topic/);
  });
  it("rejects malformed or expired capabilities and never stores raw token", async () => {
    vi.stubEnv("GEM_TODAY_TOPIC_UNSUBSCRIBE_ENABLED", "1");
    mock.query.mockResolvedValue([{ valid: false }]);
    mock.execute.mockResolvedValue(1);
    expect((await POST(post(endpoint, {token:"<bad>",unsubscribe:"yes"}))).status).toBe(400);
    expect(mock.query).not.toHaveBeenCalled();
    expect((await POST(post(URL_WITH_TOKEN,{"List-Unsubscribe":"One-Click"}))).status).toBe(400);
    const issued = new URL((await issueTopicUnsubscribeUrl("TEST@example.test","navigator"))!);
    expect(issued.origin).toMatch(/^https?:\/\//);
    expect(issued.searchParams.get("token")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(issued.search).not.toContain("example.test");
    expect(mock.execute.mock.calls[0][1]).toMatch(/^[a-f0-9]{64}$/);
    expect(mock.execute.mock.calls[0][2]).toBe("test@example.test");
  });
  it("requires confirmed and unrevoked grant with no scoped or legacy suppression", async () => {
    mock.query.mockResolvedValue([{ eligible: false }]);
    expect(await hasActiveLocalTopicConsent("test@example.test","navigator")).toBe(false);
    expect(mock.query.mock.calls[0][0].join("")).toMatch(/revoked_at IS NULL[\s\S]*newsletter_topic_suppressions[\s\S]*status = 'unsubscribed'/);
  });
  it("bounds cleanup and only deletes expired confirmation requests", async () => {
    vi.stubEnv("GEM_TODAY_TOPIC_RETENTION_ENABLED","1");
    await expect(deleteExpiredTopicConfirmations(501)).rejects.toThrow("1 to 500");
    expect(mock.execute).not.toHaveBeenCalled();
    mock.execute.mockResolvedValue(23);
    expect(await deleteExpiredTopicConfirmations(23)).toBe(23);
    expect(mock.execute.mock.calls[0][0].join("")).toMatch(/expires_at <= NOW\(\)[\s\S]*FOR UPDATE SKIP LOCKED[\s\S]*DELETE FROM newsletter_topic_confirmations/);
    expect(mock.execute.mock.calls[0][1]).toBe(23);
  });
});
