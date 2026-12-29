// Temporary, preview-only inference path for synthetic support fixtures.
// The production provider and all real-client requests remain unchanged.
export const QA_WORKERS_AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const QA_IDS = new Set(["support-qa-alpha", "support-qa-beta"]);

export function workersAiQaConfig(userId: string) {
  if (process.env.VERCEL_ENV !== "preview" || !QA_IDS.has(userId)) return null;
  const token = process.env.GEM_SUPPORT_QA_WORKERS_AI_TOKEN?.trim();
  const accountId = process.env.GEM_SUPPORT_QA_WORKERS_AI_ACCOUNT_ID?.trim();
  if (!token || !accountId || !/^[a-f0-9]{32}$/i.test(accountId)) return null;
  return { token, accountId };
}

export async function invokeWorkersAiQa(
  config: NonNullable<ReturnType<typeof workersAiQaConfig>>,
  messages: readonly { role: "system" | "user" | "assistant"; content: string }[],
): Promise<{ text: string; status: "available" | "rate_limited" | "budget_limited" | "unavailable" }> {
  try {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/ai/run/${QA_WORKERS_AI_MODEL}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messages, max_tokens: 350, temperature: 0.2, stream: false }),
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
        redirect: "error",
      },
    );
    if (!response.ok) return { text: "", status: response.status === 429 ? "rate_limited" : response.status === 402 ? "budget_limited" : "unavailable" };
    const body: unknown = await response.json();
    if (!body || typeof body !== "object" || !("success" in body) || body.success !== true || !("result" in body)) return { text: "", status: "unavailable" };
    const result = body.result;
    const text = result && typeof result === "object" && "response" in result && typeof result.response === "string" ? result.response.trim().slice(0, 1500) : "";
    return { text, status: text ? "available" : "unavailable" };
  } catch {
    return { text: "", status: "unavailable" };
  }
}
