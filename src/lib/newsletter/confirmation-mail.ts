import { renderGemTodayConfirmation } from "./confirmation-brand";
import type { NewsletterTopic } from "./topics";

const from = "GEM Today <updates@news.gemcybersecurityassist.com>";
const endpoint = "https://api.resend.com/emails";
export type ConfirmationResult = { outcome: "accepted" | "rejected" | "uncertain" | "disabled" };
type TransportInput = {
  enabled: boolean;
  // Intended for a restricted sending-only API key scoped to news.gemcybersecurityassist.com.
  key?: string;
  email: string;
  tokenHash: string;
  topics: readonly NewsletterTopic[];
  link: URL;
  // Tests inject a fetch substitute; live callers must choose fetch explicitly.
  fetcher?: typeof fetch;
};
export async function sendGemTodayConfirmation(input: TransportInput): Promise<ConfirmationResult> {
  if (input.enabled !== true || !input.key?.trim() || !input.fetcher) return {outcome:"disabled"};
  if (input.email.length > 254 || !/^[^\r\n\s@,<>;]+@[^\r\n\s@,<>;]+\.[^\r\n\s@,<>;]+$/.test(input.email) ||
      !/^[a-f0-9]{64}$/.test(input.tokenHash) || input.topics.length === 0) return {outcome:"rejected"};
  const payload = renderGemTodayConfirmation(input.topics, input.link);
  try {
    const response = await input.fetcher(endpoint, {
      method:"POST", redirect:"error", signal:AbortSignal.timeout(7000),
      headers: {Authorization:`Bearer ${input.key.trim()}`, "Content-Type":"application/json",
        "Idempotency-Key":`gem-today-confirm/${input.tokenHash}`, "User-Agent":"gem-today-confirmation/1.0"},
      body:JSON.stringify({from,to:[input.email],subject:"Confirm your GEM Today topics",...payload}),
    });
    if (response.ok) {
      const body: unknown = await response.json();
      return {outcome:typeof body==="object" && body!==null && "id" in body && typeof body.id==="string" && body.id.length>0?"accepted":"uncertain"};
    }
    // On ambiguous responses, the externally delivered confirmation link must remain valid.
    // A timeout/409/5xx is not proof of rejection; do not create an automatic replacement send.
    if ([400,401,403,404,422,429].includes(response.status)) return {outcome:"rejected"};
    return {outcome:"uncertain"};
  } catch {return {outcome:"uncertain"};}
}
