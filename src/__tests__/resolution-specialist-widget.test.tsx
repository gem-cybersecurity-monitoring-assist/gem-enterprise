// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AIChatWidget } from "@/components/AIChatWidget";
function response(body: unknown) { return { ok: true, json: async () => body } as Response; }
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("GEM live AI specialist chat", () => {
  it("keeps the same thread, labels the AI specialist, and preserves genuine human support", async () => {
    let id = 0;
    vi.stubGlobal("crypto", {
      subtle: { digest: vi.fn(async () => new Uint8Array(32).fill(1).buffer) },
      randomUUID: vi.fn(() => `uuid-${++id}`),
    });
    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      switch (String(url)) {
        case "/api/assistant/session": return response({ ok: true, sessionId: "ai-1" });
        case "/api/support/session/start": return response({ sessionId: "support-1", requiresConsent: true });
        case "/api/support/session/consent": return response({ success: true, greeting: "Ready." });
        case "/api/support/message": {
          const body = JSON.parse(String(init?.body));
          expect(body.sessionId).toBe("support-1");
          if (body.message === "Connect me to the AI resolution specialist.") {
            return response({ messageId: "specialist-1", reply: "Let's review the unresolved issue.", supportMode: "resolution_specialist", responseSource: "gateway" });
          }
          return response({ messageId: "check-1", reply: "I checked: 1 accessible workspace.", supportMode: "resolution_specialist", responseSource: "policy", privateAccountCheck: true });
        }
        default: throw new Error("Unexpected request");
      }
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<AIChatWidget />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    fireEvent.click(screen.getByRole("button", { name: "Accept & continue" }));
    await screen.findByText("Ready.");
    fireEvent.click(screen.getByRole("button", { name: "Live AI specialist" }));
    expect(await screen.findByText("GEM Resolution Specialist · AI")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Check my workspace access", exact: true }));
    expect(await screen.findByText("I checked: 1 accessible workspace.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Request human support" })).toBeTruthy();
    expect(screen.getByText("Let's review the unresolved issue.")).toBeTruthy();
  });
});
