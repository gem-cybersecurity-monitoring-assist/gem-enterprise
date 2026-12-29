import { afterEach, describe, expect, it, vi } from "vitest";
import { invokeWorkersAiQa, QA_WORKERS_AI_MODEL, workersAiQaConfig } from "./support-workers-ai-qa";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const accountId = "a".repeat(32);
const token = "synthetic-test-token";
describe("isolated Workers AI support QA", () => {
  it("restricts inference to preview and the two synthetic fixture identities", () => {
    vi.stubEnv("GEM_SUPPORT_QA_WORKERS_AI_ACCOUNT_ID", accountId);
    vi.stubEnv("GEM_SUPPORT_QA_WORKERS_AI_TOKEN", token);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(workersAiQaConfig("support-qa-alpha")).toBeNull();
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(workersAiQaConfig("real-client")).toBeNull();
    expect(workersAiQaConfig("support-qa-alpha")).toEqual({ accountId, token });
    vi.stubEnv("GEM_SUPPORT_QA_WORKERS_AI_TOKEN", "");
    expect(workersAiQaConfig("support-qa-beta")).toBeNull();
  });
  it("calls only the fixed free-eligible model, with bounded output", async () => {
    const mock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, result: { response: "Open Organization Workspace." } })));
    vi.stubGlobal("fetch", mock);
    const result = await invokeWorkersAiQa({ accountId, token }, [{ role: "user", content: "Synthetic support question" }]);
    expect(result).toEqual({ text: "Open Organization Workspace.", status: "available" });
    const [url, options] = mock.mock.calls[0];
    expect(url).toBe(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${QA_WORKERS_AI_MODEL}`);
    expect(options.redirect).toBe("error");
    expect(JSON.parse(options.body)).toMatchObject({ max_tokens: 350, stream: false });
  });
  it("fails closed on limited quota or invalid response", async () => {
    const mock = vi.fn().mockResolvedValueOnce(new Response("", { status: 429 })).mockResolvedValueOnce(new Response(JSON.stringify({ success: true, result: {} })));
    vi.stubGlobal("fetch", mock);
    expect(await invokeWorkersAiQa({ accountId, token }, [])).toEqual({ text: "", status: "rate_limited" });
    expect(await invokeWorkersAiQa({ accountId, token }, [])).toEqual({ text: "", status: "unavailable" });
  });
});
