import { describe, expect, it, vi } from "vitest";
import { scheduleApprovedBufferTikTok } from "@/lib/social-media/providers/buffer/tiktok-scheduling";

const target = { apiKey: "fixture", workspaceId: "ws", organizationId: "org", channelId: "ch", serviceId: "tiktok-id" };
const request = {
  workspaceId: "ws", approvalId: "approval", contentVersionId: "version",
  assetSha256: "a".repeat(64), bufferAssetId: "buffer-video", caption: "approved caption", dueAt: "2030-01-02T00:00:00.000Z",
};
const channel = {
  id: "ch", organizationId: "org", serviceId: "tiktok-id", service: "tiktok", isDisconnected: false,
  isLocked: false, isQueuePaused: false, allowedActions: ["scheduleUpdates"], metadata: { defaultToReminders: false },
};
const post = { id: "post", channelId: "ch", dueAt: request.dueAt, status: "scheduled" };
function fixture() {
  const send = vi.fn(async () => Response.json({ data: { createPost: { __typename: "PostActionSuccess", post } } }));
  const transport = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    if (body.query.startsWith("query")) return Response.json({ data: { channels: [channel] } });
    return send();
  });
  const reserveApprovedSchedule = vi.fn(async (): Promise<"reserved" | "denied" | "already_reserved"> => "reserved");
  const saveReceipt = vi.fn(async () => {});
  return { send, transport, reserveApprovedSchedule, saveReceipt, now: () => Date.parse("2030-01-01T00:00:00Z") };
}

describe("Buffer TikTok scheduling candidate", () => {
  it("makes no calls until enabled and rejects the wrong workspace", async () => {
    const deps = fixture();
    expect(await scheduleApprovedBufferTikTok(request, target, deps)).toMatchObject({ reason: "disabled" });
    expect(await scheduleApprovedBufferTikTok(request, { ...target, workspaceId: "other" }, deps, true)).toMatchObject({ reason: "invalid_request" });
    expect(deps.transport).not.toHaveBeenCalled();
  });

  it("makes only the read query if the transactional approval denies scheduling", async () => {
    const deps = fixture();
    deps.reserveApprovedSchedule.mockResolvedValueOnce("denied");
    expect(await scheduleApprovedBufferTikTok(request, target, deps, true)).toMatchObject({ reason: "denied" });
    expect(deps.transport).toHaveBeenCalledTimes(1);
    expect(deps.send).not.toHaveBeenCalled();
  });

  it("schedules the pinned channel, approved asset and exact time after reservation", async () => {
    const deps = fixture();
    expect(await scheduleApprovedBufferTikTok(request, target, deps, true)).toMatchObject({ status: "scheduled" });
    expect(deps.reserveApprovedSchedule).toHaveBeenCalledWith(expect.objectContaining({
      request, target: expect.not.objectContaining({ apiKey: expect.anything() }), fingerprint: expect.stringMatching(/^[a-f0-9]{64}$/),
    }));
    expect(deps.reserveApprovedSchedule.mock.invocationCallOrder[0]).toBeLessThan(deps.send.mock.invocationCallOrder[0]);
    const input = JSON.parse(String(deps.transport.mock.calls[1][1]?.body)).variables.input;
    expect(input).toMatchObject({ channelId: "ch", assets: [{ video: { id: "buffer-video" } }], text: request.caption,
      mode: "customScheduled", schedulingType: "automatic", dueAt: request.dueAt });
    expect(deps.saveReceipt).toHaveBeenCalledWith(expect.objectContaining({ providerPostId: "post", providerStatus: "scheduled" }));
  });

  it("does not send another mutation if a prior request is still reserved after lost confirmation", async () => {
    const deps = fixture();
    deps.send.mockRejectedValueOnce(new Error("network"));
    deps.reserveApprovedSchedule.mockResolvedValueOnce("reserved").mockResolvedValueOnce("already_reserved");
    expect(await scheduleApprovedBufferTikTok(request, target, deps, true)).toMatchObject({ status: "receipt_unconfirmed", retryAllowed: false });
    expect(await scheduleApprovedBufferTikTok(request, target, deps, true)).toMatchObject({ reason: "already_reserved" });
    expect(deps.send).toHaveBeenCalledTimes(1);
  });

  it("does not report a returned draft as scheduled", async () => {
    const deps = fixture();
    deps.send.mockResolvedValueOnce(Response.json({ data: { createPost: {
      __typename: "PostActionSuccess", post: { ...post, status: "draft" },
    } } }));
    expect(await scheduleApprovedBufferTikTok(request, target, deps, true)).toMatchObject({
      status: "provider_state_other", receipt: { providerStatus: "draft" },
    });
  });

  it("does not report success if saving the receipt fails after acceptance", async () => {
    const deps = fixture();
    deps.saveReceipt.mockRejectedValueOnce(new Error("database"));
    expect(await scheduleApprovedBufferTikTok(request, target, deps, true)).toMatchObject({ status: "receipt_unconfirmed", retryAllowed: false });
    expect(deps.send).toHaveBeenCalledTimes(1);
  });
});
