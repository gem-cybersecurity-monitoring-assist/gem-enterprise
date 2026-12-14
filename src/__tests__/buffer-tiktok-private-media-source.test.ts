import type { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createBufferPrivateVideoLoader, getVerifiedPrivateVideoUrl } from "@/lib/social-media/providers/buffer/tiktok-private-media-source";

const bytes = new Uint8Array([1, 2, 3]);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const origin = "https://abcdefghijklmnopqrst.supabase.co";
const objectPath = `renders/workspace/content/render/${sha256}-video.mp4`;
const entry = { renderJobId: "render", contentId: "content", fileName: "video.mp4", mimeType: "video/mp4", size: 3, sha256,
  storageRef: `${origin}/storage/v1/object/private-videos/${objectPath}` };
const selected = { workspaceId: "workspace", organizationId: "org", mediaAssetId: "asset", authorizationId: "consent" };

function fixture() {
  const tx = {
    mediaAsset: { findFirst: vi.fn(async () => ({
      storageRef: entry.storageRef, mediaAssetId: "asset", ownerId: "owner", mimeType: entry.mimeType,
      fileSize: entry.size, checksum: sha256, metadata: { verifiedUploadId: "receipt", renderJobId: "render" },
    })) },
    $queryRaw: vi.fn(async () => [entry]),
  };
  const database = { $transaction: vi.fn(async (work: (t: typeof tx) => Promise<unknown>) => work(tx)) };
  const transport = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    new Response(bytes, { headers: { "content-type": "video/mp4", "content-length": "3" } }));
  const checkConsent = vi.fn<() => Promise<Date | null>>(async () => new Date());
  const loader = createBufferPrivateVideoLoader({
    database: database as unknown as PrismaClient, workspaceId: "workspace", organizationId: "org", actorId: "owner",
    storageOrigin: origin, storageBucket: "private-videos", storagePrefix: "renders", storageApiKey: "fixture-api",
    storageReadToken: "fixture-read", transport, checkConsent,
  });
  return { tx, transport, checkConsent, loader };
}

describe("trusted Buffer private video loader", () => {
  it("reconstructs only the exact authenticated private object URL", () => {
    expect(getVerifiedPrivateVideoUrl(origin, "private-videos", "renders", "workspace", entry))
      .toBe(`${origin}/storage/v1/object/authenticated/private-videos/${objectPath}`);
    for (const storageRef of [entry.storageRef + "?token=fixture", entry.storageRef.replace("/object/", "/object/public/"), entry.storageRef.replace(origin, "https://elsewhere.example")]) {
      expect(getVerifiedPrivateVideoUrl(origin, "private-videos", "renders", "workspace", { ...entry, storageRef })).toBeNull();
    }
  });

  it("checks upload consent and worker evidence before reading from storage", async () => {
    const f = fixture();
    const result = await f.loader(selected, 100);
    expect(result?.proof).toMatchObject({ sha256, size: 3 });
    expect([...result!.bytes]).toEqual([...bytes]);
    expect(f.checkConsent.mock.invocationCallOrder[0]).toBeLessThan(f.transport.mock.invocationCallOrder[0]);
    expect(f.transport).toHaveBeenCalledWith(`${origin}/storage/v1/object/authenticated/private-videos/${objectPath}`, expect.objectContaining({
      redirect: "error", cache: "no-store", headers: { Authorization: "Bearer fixture-read", apikey: "fixture-api" },
    }));
  });

  it("never sends a credential for missing, substituted, or cross-workspace evidence", async () => {
    const f = fixture();
    f.checkConsent.mockResolvedValueOnce(null);
    expect(await f.loader(selected, 100)).toBeNull();
    f.tx.$queryRaw.mockResolvedValueOnce([{ ...entry, storageRef: "https://elsewhere.example/asset" }]);
    expect(await f.loader(selected, 100)).toBeNull();
    expect(await f.loader({ ...selected, workspaceId: "other" }, 100)).toBeNull();
    expect(f.transport).not.toHaveBeenCalled();
  });

  it("refuses truncation, oversized streams and different content despite matching headers", async () => {
    for (const body of [new Uint8Array([1, 2]), new Uint8Array([1, 2, 3, 4]), new Uint8Array([3, 2, 1])]) {
      const f = fixture();
      f.transport.mockResolvedValueOnce(new Response(body, { headers: { "content-type": "video/mp4", "content-length": "3" } }));
      expect(await f.loader(selected, 100)).toBeNull();
    }
  });
});
