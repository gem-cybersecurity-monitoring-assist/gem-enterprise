import { z } from "zod";

const endpoint = "https://api.buffer.com";
const readChannel = `query TokMetricChannelPreflight($organizationId: OrganizationId!) {
  channels(input: { organizationId: $organizationId }) {
    id organizationId service serviceId
    isDisconnected isLocked isQueuePaused allowedActions
    metadata { ... on TiktokMetadata { defaultToReminders } }
  }
}`;

const identifier = z.string().trim().min(1).max(256);
const channel = z.object({
  id: identifier,
  organizationId: identifier,
  service: z.string(),
  serviceId: z.string(),
  isDisconnected: z.boolean(),
  isLocked: z.boolean(),
  isQueuePaused: z.boolean(),
  allowedActions: z.array(z.string()),
  metadata: z.object({ defaultToReminders: z.boolean().optional() }).nullable(),
});
const responseSchema = z.object({
  data: z.object({ channels: z.array(channel) }),
  errors: z.array(z.unknown()).optional(),
});
const targetSchema = z.object({
  apiKey: z.string().trim().min(1),
  organizationId: identifier,
  channelId: identifier,
  serviceId: identifier,
});

export type BufferTikTokPreflight =
  | { status: "channel_verified"; publishingEnabled: false }
  | { status: "blocked"; reason: "not_configured" | "provider_unavailable" | "channel_mismatch" |
      "channel_disconnected" | "channel_locked" | "queue_paused" | "schedule_permission_missing" |
      "automatic_mode_unverified"; publishingEnabled: false };

const blocked = (reason: Extract<BufferTikTokPreflight, { status: "blocked" }>["reason"]): BufferTikTokPreflight =>
  ({ status: "blocked", reason, publishingEnabled: false });

/** Internal preflight only. Build the target from an owner-approved mapping, never from a browser payload.
 * serviceId is Buffer's verified platform ID, not a guessed match to a TikTok OAuth open ID. */
export async function preflightBufferTikTok(
  target: z.input<typeof targetSchema>,
  transport: typeof fetch = fetch,
): Promise<BufferTikTokPreflight> {
  const input = targetSchema.safeParse(target);
  if (!input.success) return blocked("not_configured");
  const { apiKey, organizationId, channelId, serviceId } = input.data;
  try {
    const response = await transport(endpoint, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: readChannel, variables: { organizationId } }),
    });
    if (!response.ok) return blocked("provider_unavailable");
    const parsed = responseSchema.safeParse(await response.json());
    if (!parsed.success || parsed.data.errors?.length) return blocked("provider_unavailable");
    const matches = parsed.data.data.channels.filter(item => item.id === channelId);
    const channel = matches[0];
    if (matches.length !== 1 || channel.organizationId !== organizationId ||
        channel.service !== "tiktok" || channel.serviceId !== serviceId) return blocked("channel_mismatch");
    if (channel.isDisconnected) return blocked("channel_disconnected");
    if (channel.isLocked) return blocked("channel_locked");
    if (channel.isQueuePaused) return blocked("queue_paused");
    if (!channel.allowedActions.includes("scheduleUpdates")) return blocked("schedule_permission_missing");
    if (channel.metadata?.defaultToReminders !== false) return blocked("automatic_mode_unverified");
    return { status: "channel_verified", publishingEnabled: false };
  } catch {
    // Never include an API key, account identifier, or upstream body in the result.
    return blocked("provider_unavailable");
  }
}
