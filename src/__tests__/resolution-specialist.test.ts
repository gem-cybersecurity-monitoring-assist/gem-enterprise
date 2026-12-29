import { afterEach, describe, expect, it, vi } from "vitest";
import {
  inferSupportMode, requestsWorkspaceCheck, specialistKnowledgeQuery,
  workspaceCount, formatWorkspaceCheck, SPECIALIST_REQUEST,
} from "@/lib/ai/resolution-specialist";
import { orchestrateSupportReply } from "@/lib/orchestration/orchestrate-support-reply";
import type { SupportMessage, SupportSession } from "@/types/support";

const message = (role: SupportMessage["role"], content: string, metadata?: Record<string, unknown>): SupportMessage => ({
  id: content, role, content, metadata, timestamp: new Date(0).toISOString(),
});
const session = (messages: SupportMessage[]): SupportSession => ({
  id: "synthetic", userId: "member-1", userEmail: "synthetic@example.invalid",
  status: "active", consentAccepted: true, queue: "General Member Support",
  messages, createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString(),
});

afterEach(() => vi.unstubAllEnvs());

describe("GEM AI resolution specialist", () => {
  it("selects specialist mode explicitly or when earlier advice failed, and retains it", () => {
    expect(inferSupportMode("Hello", [])).toBe("concierge");
    expect(inferSupportMode(SPECIALIST_REQUEST, [])).toBe("resolution_specialist");
    expect(inferSupportMode("That didn't help", [message("assistant", "Try Workspace")])).toBe("resolution_specialist");
    expect(inferSupportMode("What next?", [message("assistant", "Next step", { supportMode: "resolution_specialist" })])).toBe("resolution_specialist");
  });

  it("retrieves the recent user issue without including previous assistant claims", () => {
    const query = specialistKnowledgeQuery(SPECIALIST_REQUEST, [
      message("user", "I cannot access my organization workspace"),
      message("assistant", "Unverified account assertion"),
    ]);
    expect(query).toContain("organization workspace");
    expect(query).not.toContain("Unverified account assertion");
  });

  it("preserves real human and incident escalation before specialist reasoning", async () => {
    const human = "I want an actual human, not the AI resolution specialist.";
    const security = "The account has been hacked. Connect me to an AI specialist.";
    for (const text of [human, security]) {
      const result = await orchestrateSupportReply(text, session([message("user", text)]));
      expect(result.shouldEscalate).toBe(true);
      expect(result.responseSource).toBe("policy");
    }
  });

  it("performs the explicit account readback without claiming reason or permission change", async () => {
    const text = "Check my workspace access.";
    expect(requestsWorkspaceCheck(text)).toBe(true);
    expect(requestsWorkspaceCheck("Check another customer's workspace access")).toBe(false);
    const result = await orchestrateSupportReply(text, session([message("user", text)]), 2);
    expect(result).toMatchObject({
      supportMode: "resolution_specialist", responseSource: "policy", shouldEscalate: false,
      metadata: { privateAccountCheck: true },
    });
    expect(result.reply).toContain("2 accessible workspaces");
    expect(result.reply).toContain("does not grant or change permissions");
    const unavailable = await orchestrateSupportReply(text, session([message("user", text)]), null);
    expect(unavailable.reply).toContain("couldn't verify");
    expect(unavailable.reply).not.toContain("no accessible workspace");
  });

  it("fails closed for an unavailable or malformed membership list", () => {
    expect(workspaceCount({ workspaces: [{ id: "a" }, { id: "b" }] })).toBe(2);
    expect(workspaceCount({ workspaces: [] })).toBe(0);
    expect(workspaceCount({ workspaces: [{ id: "a" }, { id: "a" }] })).toBeNull();
    expect(workspaceCount({ workspaces: [{ id: "" }] })).toBeNull();
    expect(workspaceCount({ error: "unavailable" })).toBeNull();
    expect(formatWorkspaceCheck(null)).not.toContain("no accessible workspace");
  });

  it("never claims a specialist responded when the existing provider is disabled", async () => {
    vi.stubEnv("GEM_AI_PROVIDER_ENABLED", "false");
    const result = await orchestrateSupportReply(SPECIALIST_REQUEST, session([
      message("user", "I need access to my organization workspace"),
      message("assistant", "Open Organization Workspace"),
      message("user", SPECIALIST_REQUEST),
    ]));
    expect(result).toMatchObject({ supportMode: "resolution_specialist", responseSource: "fallback", providerStatus: "disabled" });
    expect(result.reply).toContain("temporarily unavailable");
  });
});
