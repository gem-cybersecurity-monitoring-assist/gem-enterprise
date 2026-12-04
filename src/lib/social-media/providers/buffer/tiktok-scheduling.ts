import { createHash } from "node:crypto";
import { z } from "zod";
import { preflightBufferTikTok } from "./tiktok-preflight";

const id = z.string().trim().min(1).max(256);
const approvedRequest = z.object({
  workspaceId: id,
  approvalId: id,
  contentVersionId: id,
  assetSha256: z.string().regex(/^[a-f0-9]{64}$/),
  bufferAssetId: id,
  caption: z.string().max(2200),
  dueAt: z.string().datetime({ precision: 3 }),
});
const createPost = `mutation ScheduleApprovedTikTok($input: CreatePostInput!) {
  createPost(input: $input) {
    __typename
    ... on PostActionSuccess { post { id channelId dueAt status } }
  }
}`;
const receiptSchema = z.object({
  __typename: z.literal("PostActionSuccess"),
  post: z.object({ id, channelId: id, dueAt: z.string().datetime({ offset: true }), status: z.string() }),
});
type Request = z.input<typeof approvedRequest>;
type Target = { apiKey: string; organizationId: string; channelId: string; serviceId: string; workspaceId: string };
type Reservation = { workspaceId: string; approvalId: string; fingerprint: string };
type Receipt = { providerPostId: string; providerStatus: string; dueAt: string };
export type BufferTikTokScheduleStore = {
  /** MUST atomically revalidate owner authorization, active workspace, media/asset mapping, gate and time;
   * reserve uniquely by workspace and approval ID, saving the fingerprint before returning "reserved".
   * A provider failure must never release the reservation. No production implementation is wired here. */
  reserveApprovedSchedule: (data: Reservation & { request: Request; target: Omit<Target, "apiKey"> }) => Promise<"reserved" | "already_reserved" | "denied">;
  saveReceipt: (data: Reservation & Receipt) => Promise<void>;
};
type Dependencies = BufferTikTokScheduleStore & {
  transport?: typeof fetch;
  now?: () => number;
};
type Result =
  | { status: "not_scheduled"; reason: "disabled" | "invalid_request" | "channel_not_verified" | "denied" | "already_reserved" }
  | { status: "receipt_unconfirmed"; reason: "provider_or_storage"; retryAllowed: false }
  | { status: "scheduled" | "provider_state_other"; receipt: Receipt };

export function bufferScheduleFingerprint(request: Request, mapping: Omit<Target, "apiKey">) {
  return createHash("sha256").update(JSON.stringify([
    request.workspaceId, request.approvalId, request.contentVersionId, request.assetSha256,
    request.bufferAssetId, request.caption, request.dueAt, mapping.organizationId, mapping.channelId, mapping.serviceId,
  ])).digest("hex");
}

/** Server-side candidate. An existing Buffer asset is required, so this never exposes GEM's asset URLs. */
export async function scheduleApprovedBufferTikTok(
  input: Request,
  target: Target,
  dependencies: Dependencies,
  enabled = false,
): Promise<Result> {
  if (!enabled) return { status: "not_scheduled", reason: "disabled" };
  const parsed = approvedRequest.safeParse(input);
  const now = dependencies.now ?? Date.now;
  if (!parsed.success || parsed.data.workspaceId !== target.workspaceId ||
      Date.parse(parsed.data.dueAt) <= now() + 60_000) {
    return { status: "not_scheduled", reason: "invalid_request" };
  }
  const request = parsed.data;
  const transport = dependencies.transport ?? fetch;
  const { apiKey, ...mapping } = target;
  if ((await preflightBufferTikTok(target, transport)).status !== "channel_verified") {
    return { status: "not_scheduled", reason: "channel_not_verified" };
  }
  const fingerprint = bufferScheduleFingerprint(request, mapping);
  const reservation = { workspaceId: request.workspaceId, approvalId: request.approvalId, fingerprint };
  let claimed: Awaited<ReturnType<BufferTikTokScheduleStore["reserveApprovedSchedule"]>>;
  try {
    claimed = await dependencies.reserveApprovedSchedule({ ...reservation, request, target: mapping });
  } catch {
    return { status: "not_scheduled", reason: "denied" };
  }
  if (claimed !== "reserved") return { status: "not_scheduled", reason: claimed };
  const uncertain = { status: "receipt_unconfirmed", reason: "provider_or_storage", retryAllowed: false } as const;
  try {
    const response = await transport("https://api.buffer.com", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${apiKey.trim()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        query: createPost,
        variables: { input: {
          text: request.caption, channelId: mapping.channelId, assets: [{ video: { id: request.bufferAssetId } }],
          schedulingType: "automatic", mode: "customScheduled", dueAt: request.dueAt,
          needsApproval: false, saveToDraft: false,
        } },
      }),
    });
    if (!response.ok) return uncertain;
    const envelope = z.object({
      data: z.object({ createPost: receiptSchema }),
      errors: z.array(z.unknown()).optional(),
    }).safeParse(await response.json());
    if (!envelope.success || envelope.data.errors?.length) return uncertain;
    const { post } = envelope.data.data.createPost;
    if (post.channelId !== mapping.channelId) return uncertain;
    const receipt = { providerPostId: post.id, providerStatus: post.status, dueAt: post.dueAt };
    await dependencies.saveReceipt({ ...reservation, ...receipt });
    const scheduled = post.status === "scheduled" && Date.parse(post.dueAt) === Date.parse(request.dueAt);
    return { status: scheduled ? "scheduled" : "provider_state_other", receipt };
  } catch {
    return uncertain;
  }
}
