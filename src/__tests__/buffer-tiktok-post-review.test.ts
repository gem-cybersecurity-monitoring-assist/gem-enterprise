import { type PrismaClient } from "@prisma/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { contentHash } from "@/lib/tokmetric/security";
import { getBufferPostReviewConfig, prepareBufferPostReview } from "@/lib/social-media/providers/buffer/tiktok-post-review";

const time = Date.parse("2030-01-01T12:00:00.000Z");
const candidate = {
  contentId: "content", contentVersionId: "version", mediaAssetId: "asset",
  sha256: "a".repeat(64), dueAt: "2030-01-02T13:25:00.000Z",
};
const policy = {
  workspaceId: "pinned", organizationId: "org", channelId: "ch", serviceId: "provider",
  handle: "@approved.account", actor: { userId: "owner", sessionVersion: 3 },
};
const payload = { script: "Internal script, not the caption", caption: "Exact approved caption",
  hashtags: ["internal"], settings: {}, mediaAssetIds: ["asset"] };
function fixture() {
  const tx = {
    workspaceMember: { findFirst: vi.fn<() => Promise<{ id: string } | null>>(async () => ({ id: "member" })) },
    contentVersion: { findFirst: vi.fn(async () => ({ objectHash: contentHash(payload), ...payload })) },
    mediaAsset: { findFirst: vi.fn<() => Promise<{ fileName: string; checksum: string } | null>>(async () => ({
      fileName: "private.mp4", checksum: candidate.sha256,
    })) },
  };
  const db = { $transaction: vi.fn(async (work: (inner: typeof tx) => Promise<unknown>) => work(tx)) };
  const prepare = (item = candidate, mapped = policy) =>
    prepareBufferPostReview(db as unknown as PrismaClient, mapped, item, () => time);
  return { tx, db, prepare };
}

describe("Buffer's read-only exact post review", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("only offers the review in properly configured preview deployments", () => {
    for (const [name, value] of Object.entries({
      VERCEL_ENV: "production", TOKMETRIC_BUFFER_UPLOAD_CONSENT_PREVIEW_ENABLED: "true",
      TOKMETRIC_BUFFER_UPLOAD_CONSENT_PREVIEW_WORKSPACE_ID: "pinned",
      TOKMETRIC_BUFFER_UPLOAD_CONSENT_PREVIEW_HANDLE: "@approved.account",
      TOKMETRIC_BUFFER_ORGANIZATION_ID: "org", TOKMETRIC_BUFFER_POST_REVIEW_PREVIEW_ENABLED: "true",
      TOKMETRIC_BUFFER_POST_REVIEW_PREVIEW_CHANNEL_ID: "ch", TOKMETRIC_BUFFER_POST_REVIEW_PREVIEW_SERVICE_ID: "provider",
    })) vi.stubEnv(name, value);
    expect(getBufferPostReviewConfig()).toBeNull();
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(getBufferPostReviewConfig()).toEqual({
      workspaceId: "pinned", handle: "@approved.account", organizationId: "org", channelId: "ch", serviceId: "provider",
    });
    vi.stubEnv("TOKMETRIC_BUFFER_POST_REVIEW_PREVIEW_CHANNEL_ID", "");
    expect(getBufferPostReviewConfig()).toBeNull();
  });

  it("previews the approved caption without appending hashtags or substituting the internal script", async () => {
    const f = fixture();
    expect(await f.prepare()).toEqual({
      handle: policy.handle, fileName: "private.mp4", sha256: candidate.sha256, caption: payload.caption,
      dueAt: candidate.dueAt, reviewHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      status: "preview_only", approved: false, scheduled: false,
    });
    expect(f.tx.mediaAsset.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ workspaceId: policy.workspaceId, ownerId: "owner", checksum: candidate.sha256 }),
    }));
  });

  it("binds the review fingerprint to the precise account and time", async () => {
    const f = fixture();
    const original = (await f.prepare())?.reviewHash;
    expect(original).toBeDefined();
    expect((await f.prepare({ ...candidate, dueAt: "2030-01-02T13:26:00.000Z" }))?.reviewHash).not.toEqual(original);
    expect((await f.prepare(candidate, { ...policy, channelId: "new-channel" }))?.reviewHash).not.toEqual(original);
  });

  it("refuses unauthorized, altered, or unavailable media without producing review details", async () => {
    const f = fixture();
    f.tx.workspaceMember.findFirst.mockResolvedValueOnce(null);
    expect(await f.prepare()).toBeNull();
    expect(f.tx.contentVersion.findFirst).not.toHaveBeenCalled();
    f.tx.contentVersion.findFirst.mockResolvedValueOnce({ objectHash: contentHash(payload), ...payload, caption: "edited" });
    expect(await f.prepare()).toBeNull();
    expect(await f.prepare({ ...candidate, mediaAssetId: "other" })).toBeNull();
    f.tx.mediaAsset.findFirst.mockResolvedValueOnce(null);
    expect(await f.prepare()).toBeNull();
  });

  it("refuses malformed or out-of-window posting times before storage", async () => {
    const f = fixture();
    for (const dueAt of ["2030-01-01T12:00:01.000Z", "2030-01-03T12:00:00", "2030-03-01T12:00:00.000Z"]) {
      expect(await f.prepare({ ...candidate, dueAt })).toBeNull();
    }
    expect(f.db.$transaction).not.toHaveBeenCalled();
  });

  it("does not allow a browser to override the caption, account, or permissions", async () => {
    const f = fixture();
    for (const override of [{ caption: "browser override" }, { channelId: "different" }, { approved: true }]) {
      expect(await f.prepare({ ...candidate, ...override })).toBeNull();
    }
    expect(f.db.$transaction).not.toHaveBeenCalled();
  });
});
