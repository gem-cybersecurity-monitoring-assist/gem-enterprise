import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { uploadApprovedBufferTikTokVideo } from "@/lib/social-media/providers/buffer/tiktok-media-upload";

const target = { workspaceId: "workspace", organizationId: "buffer-org", apiKey: "fixture" };
const binding = { workspaceId: target.workspaceId, organizationId: target.organizationId,
  mediaAssetId: "video", authorizationId: "upload-consent" };
function fixture() {
  const bytes = new Uint8Array([1, 2, 3, 4]);
  const proof = { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.length, mimeType: "video/mp4" as const };
  const uploaded = { id: "buffer-file", status: "ready", type: "video", mimeType: proof.mimeType, size: proof.size,
    source: "https://fixture.invalid/provider-asset" };
  const transport = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => Response.json(uploaded, { status: 201 }));
  const loadApprovedVideo = vi.fn<() => Promise<{ proof: typeof proof; bytes: Uint8Array } | null>>(async () => ({ proof, bytes }));
  const reserveUpload = vi.fn(async (): Promise<"reserved" | "denied" | "already_reserved"> => "reserved");
  const saveReceipt = vi.fn(async () => {});
  return { bytes, proof, uploaded, transport, loadApprovedVideo, reserveUpload, saveReceipt };
}

describe("Buffer private-byte upload staging", () => {
  it("does nothing when off or outside the approved organization", async () => {
    const f = fixture();
    expect(await uploadApprovedBufferTikTokVideo(binding, target, f)).toMatchObject({ reason: "disabled" });
    expect(await uploadApprovedBufferTikTokVideo({ ...binding, organizationId: "wrong" }, target, f, true))
      .toMatchObject({ reason: "invalid_target" });
    expect(f.loadApprovedVideo).not.toHaveBeenCalled();
    expect(f.transport).not.toHaveBeenCalled();
  });

  it("checks approval and checksum before reservation or network", async () => {
    const f = fixture();
    f.loadApprovedVideo.mockResolvedValueOnce(null).mockResolvedValueOnce({ bytes: new Uint8Array([4, 3, 2, 1]), proof: f.proof });
    for (let n = 0; n < 2; n++) {
      expect(await uploadApprovedBufferTikTokVideo(binding, target, f, true)).toMatchObject({ reason: "invalid_asset" });
    }
    expect(f.reserveUpload).not.toHaveBeenCalled();
    expect(f.transport).not.toHaveBeenCalled();
  });

  it("sends only the hashed bytes after a unique reservation and stores a sanitized receipt", async () => {
    const f = fixture();
    const original = [...f.bytes];
    f.reserveUpload.mockImplementationOnce(async () => { f.bytes.fill(0); return "reserved"; });
    expect(await uploadApprovedBufferTikTokVideo(binding, target, f, true)).toEqual({ status: "uploaded", bufferAssetId: "buffer-file" });
    expect(f.reserveUpload.mock.invocationCallOrder[0]).toBeLessThan(f.transport.mock.invocationCallOrder[0]);
    const [url, init] = f.transport.mock.calls[0];
    expect(url).toBe("https://uploads.buffer.com/uploads");
    expect(init).toMatchObject({ method: "POST", redirect: "error", headers: {
      "Tus-Resumable": "1.0.0", "Upload-Length": "4",
      "Upload-Metadata": `filename ${Buffer.from("video.mp4").toString("base64")},organizationId ${Buffer.from("buffer-org").toString("base64")}`,
    } });
    expect([...(new Uint8Array(init?.body as ArrayBuffer))]).toEqual(original);
    expect(f.saveReceipt).toHaveBeenCalledExactlyOnceWith({ ...binding, ...f.proof, bufferAssetId: "buffer-file" });
  });

  it("does not resend an already-reserved upload after an ambiguous response", async () => {
    const f = fixture();
    f.transport.mockRejectedValueOnce(new Error("response unavailable"));
    f.reserveUpload.mockResolvedValueOnce("reserved").mockResolvedValueOnce("already_reserved");
    expect(await uploadApprovedBufferTikTokVideo(binding, target, f, true))
      .toEqual({ status: "receipt_unconfirmed", retryAllowed: false });
    expect(await uploadApprovedBufferTikTokVideo(binding, target, f, true)).toMatchObject({ reason: "already_reserved" });
    expect(f.transport).toHaveBeenCalledTimes(1);
    expect(f.saveReceipt).not.toHaveBeenCalled();
  });

  it("does not save a receipt with changed size, changed MIME type, or a non-ready asset", async () => {
    for (const change of [{ size: 8 }, { mimeType: "video/webm" }, { status: "processing" }]) {
      const f = fixture();
      f.transport.mockResolvedValueOnce(Response.json({ ...f.uploaded, ...change }, { status: 201 }));
      expect(await uploadApprovedBufferTikTokVideo(binding, target, f, true)).toMatchObject({ status: "receipt_unconfirmed" });
      expect(f.saveReceipt).not.toHaveBeenCalled();
    }
  });

  it("does not claim completion if receipt storage fails", async () => {
    const f = fixture();
    f.saveReceipt.mockRejectedValueOnce(new Error("storage unavailable"));
    expect(await uploadApprovedBufferTikTokVideo(binding, target, f, true))
      .toEqual({ status: "receipt_unconfirmed", retryAllowed: false });
  });
});
