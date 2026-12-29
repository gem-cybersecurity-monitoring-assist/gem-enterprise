import type { SupportMessage } from "@/types/support";

export type SupportMode = "concierge" | "resolution_specialist";
export const SPECIALIST_REQUEST = "Connect me to the AI resolution specialist.";
export const WORKSPACE_CHECK_REQUEST = "Check my workspace access.";

// Explicit AI specialist requests are distinct from requests for a real person.
// Existing policy always runs first, including security and human handoffs.
export function requestsResolutionSpecialist(message: string): boolean {
  return /\b(?:ai\s+(?:resolution\s+)?specialist|advanced\s+ai\s+(?:agent|support)|higher\s+ai\s+agent)\b/i.test(message);
}

export function requestsWorkspaceCheck(message: string): boolean {
  return /^(?:please\s+)?(?:check|review|verify)\s+my\s+workspace\s+access[.!?]?$/i.test(message.trim());
}

export function inferSupportMode(message: string, history: readonly SupportMessage[]): SupportMode {
  if (requestsResolutionSpecialist(message) || requestsWorkspaceCheck(message)) return "resolution_specialist";
  const previous = history.filter((entry) => entry.role === "assistant");
  if (previous.some((entry) => entry.metadata?.supportMode === "resolution_specialist")) {
    return "resolution_specialist";
  }
  // Move beyond generic guidance when the customer reports a failed attempt.
  if (previous.length > 0 && /\b(?:that (?:did not|didn't|does not|doesn't) help|still (?:not working|unable to|cannot|can't)|not resolved|did not solve|didn't solve)\b/i.test(message)) {
    return "resolution_specialist";
  }
  return "concierge";
}

export function specialistKnowledgeQuery(message: string, history: readonly { role: string; content: string }[]): string {
  // Include only earlier user issues, not assistant claims or account checks,
  // and retain the existing bounded knowledge retrieval path.
  const previous = history.filter((entry) => entry.role === "user").slice(-3)
    .map((entry) => entry.content.slice(0, 600));
  return [message.slice(0, 2000), ...previous.reverse()].join("\n");
}

export function workspaceCount(value: unknown): number | null {
  if (!value || typeof value !== "object") return null;
  const rows = (value as { workspaces?: unknown }).workspaces;
  if (!Array.isArray(rows)) return null;
  const ids = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== "object" || typeof row.id !== "string" || !row.id.trim() || ids.has(row.id)) {
      return null;
    }
    ids.add(row.id);
  }
  return ids.size;
}

export function formatWorkspaceCheck(count: number | null): string {
  if (count === null) return "I couldn't verify your workspace access right now. I haven't changed your account. You can retry, or request human support to investigate.";
  if (count === 0) return "I checked your account's assigned workspace access: no accessible workspace was returned. This does not establish why. Open Organization Workspace or request human support for an access review.";
  return `I checked your account's assigned workspace access: ${count} accessible workspace${count === 1 ? "" : "s"} returned. Open Organization Workspace to view them. This check does not grant or change permissions.`;
}
