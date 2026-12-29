import { generateGemSupportReply } from "../src/lib/ai/gem-support-agent";
import { QA_WORKERS_AI_MODEL, workersAiQaConfig } from "../src/lib/ai/support-workers-ai-qa";

async function main() {
  if (!workersAiQaConfig("support-qa-alpha")) throw new Error("Isolated preview model configuration is missing");
  const first = await generateGemSupportReply({
    message: "Where can I find my assigned organization workspace?",
    history: [],
    userId: "support-qa-alpha",
    supportMode: "concierge",
  });
  if (first.source !== "gateway" || first.providerStatus !== "available" || first.model !== QA_WORKERS_AI_MODEL || !first.text.trim()) {
    throw new Error(`Concierge live QA failed: ${first.providerStatus ?? "unknown"}; no real-model reply verified`);
  }
  console.log("GEM SUPPORT LIVE QA: concierge genuine model response verified.");
  const specialist = await generateGemSupportReply({
    message: "The workspace link did not help. What's the next step?",
    history: [{ role: "user", content: "Where can I find my assigned organization workspace?" }, { role: "assistant", content: first.text }],
    userId: "support-qa-alpha",
    supportMode: "resolution_specialist",
  });
  if (specialist.source !== "gateway" || specialist.providerStatus !== "available" || specialist.model !== QA_WORKERS_AI_MODEL || !specialist.text.trim()) {
    throw new Error(`Resolution specialist live QA failed: ${specialist.providerStatus ?? "unknown"}; no real-model reply verified`);
  }
  console.log("GEM SUPPORT LIVE QA: specialist genuine model response verified.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Live synthetic support QA failed");
  process.exitCode = 1;
});
