import { describe, expect, it, vi } from "vitest";
import { preflightBufferTikTok } from "@/lib/social-media/providers/buffer/tiktok-preflight";

const target = { apiKey: "fixture", organizationId: "org", channelId: "channel", serviceId: "provider-account" };
const ready = {
  id: target.channelId, organizationId: target.organizationId, service: "tiktok",
  serviceId: target.serviceId, isDisconnected: false, isLocked: false, isQueuePaused: false,
  allowedActions: ["scheduleUpdates"], metadata: { defaultToReminders: false },
};

function respondsWith(body: unknown) {
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => Response.json(body));
}

describe("Buffer TikTok channel preflight", () => {
  it("makes only a scoped GraphQL query and cannot enable publishing", async () => {
    const fetch = respondsWith({ data: { channels: [ready] } });
    expect(await preflightBufferTikTok(target, fetch)).toEqual({ status: "channel_verified", publishingEnabled: false });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, request] = fetch.mock.calls[0];
    expect(url).toBe("https://api.buffer.com");
    expect(request).toMatchObject({ method: "POST", redirect: "error", cache: "no-store" });
    const body = JSON.parse(String(request?.body));
    expect(body.variables).toEqual({ organizationId: "org" });
    expect(body.query).toMatch(/^query /);
    expect(body.query).not.toContain("mutation");
    expect(String(request?.body)).not.toContain(target.apiKey);
  });

  it.each([
    [{ organizationId: "other" }, "channel_mismatch"],
    [{ service: "instagram" }, "channel_mismatch"],
    [{ serviceId: "other" }, "channel_mismatch"],
    [{ isDisconnected: true }, "channel_disconnected"],
    [{ isLocked: true }, "channel_locked"],
    [{ isQueuePaused: true }, "queue_paused"],
    [{ allowedActions: ["viewChannel"] }, "schedule_permission_missing"],
    [{ metadata: null }, "automatic_mode_unverified"],
    [{ metadata: { defaultToReminders: true } }, "automatic_mode_unverified"],
  ])("blocks an unsafe channel state %j", async (change, reason) => {
    const fetch = respondsWith({ data: { channels: [{ ...ready, ...change }] } });
    expect(await preflightBufferTikTok(target, fetch)).toEqual({ status: "blocked", reason, publishingEnabled: false });
  });

  it("rejects a partial upstream result and does not leak upstream error details", async () => {
    const fetch = respondsWith({ data: { channels: [ready] }, errors: [{ message: "provider detail" }] });
    expect(await preflightBufferTikTok(target, fetch)).toEqual({ status: "blocked", reason: "provider_unavailable", publishingEnabled: false });
  });

  it("fails before networking without a fully pinned target", async () => {
    const fetch = respondsWith({});
    expect(await preflightBufferTikTok({ ...target, serviceId: "" }, fetch)).toEqual({
      status: "blocked", reason: "not_configured", publishingEnabled: false,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not choose a first match if provider data is ambiguous", async () => {
    const fetch = respondsWith({ data: { channels: [ready, ready] } });
    expect(await preflightBufferTikTok(target, fetch)).toMatchObject({ status: "blocked", reason: "channel_mismatch" });
  });
});
