import { createHash } from "node:crypto";
import { z } from "zod";

const oneShotLimit = 100 * 1024 * 1024;
const id = z.string().trim().min(1).max(256);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const mime = z.enum(["video/mp4", "video/quicktime", "video/webm"]);
const extension = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" } as const;
const binding = z.object({ workspaceId: id, organizationId: id, mediaAssetId: id, authorizationId: id }).strict();
const officialReceipt = z.object({
  id, type: z.literal("video"), mimeType: mime, size: z.number().int().positive(), status: z.literal("ready"),
});
type Binding = z.infer<typeof binding>;
type AssetProof = { sha256: string; size: number; mimeType: z.infer<typeof mime> };
type Receipt = Binding & AssetProof & { bufferAssetId: string };

type Dependencies = {
  /** Server-owned read: first validate the scoped workspace, upload consent (not post consent), and
   * storage ownership, then enforce maxBytes while reading. Never fetch a browser-supplied URL. */
  loadApprovedVideo: (input: Binding, maxBytes: number) => Promise<{ proof: AssetProof; bytes: Uint8Array } | null>;
  /** Persist a unique attempt before transmitting. Recheck ownership, consent, category and current
   * asset digest in that transaction. Keep uncertain or completed attempts reserved. */
  reserveUpload: (input: Binding & AssetProof) => Promise<"reserved" | "denied" | "already_reserved">;
  saveReceipt: (receipt: Receipt) => Promise<void>;
  transport?: typeof fetch;
};

type Result =
  | { status: "not_uploaded"; reason: "disabled" | "invalid_target" | "invalid_asset" | "denied" | "already_reserved" }
  | { status: "receipt_unconfirmed"; retryAllowed: false }
  | { status: "uploaded"; bufferAssetId: string };

/** Unrouted staging adapter. It transfers only consented bytes, never a storage URL or a TikTok post. */
export async function uploadApprovedBufferTikTokVideo(
  candidate: Binding,
  target: { workspaceId: string; organizationId: string; apiKey: string },
  dependencies: Dependencies,
  enabled = false,
): Promise<Result> {
  if (!enabled) return { status: "not_uploaded", reason: "disabled" };
  const selected = binding.safeParse(candidate);
  const apiKey = target.apiKey.trim();
  if (!selected.success || !apiKey || selected.data.workspaceId !== target.workspaceId ||
      selected.data.organizationId !== target.organizationId) {
    return { status: "not_uploaded", reason: "invalid_target" };
  }
  const selectedBinding = selected.data;
  let bytes: ArrayBuffer;
  let proof: AssetProof;
  try {
    const loaded = await dependencies.loadApprovedVideo(selectedBinding, oneShotLimit);
    if (!loaded || !digest.safeParse(loaded.proof.sha256).success || !mime.safeParse(loaded.proof.mimeType).success ||
        loaded.bytes.byteLength !== loaded.proof.size || loaded.proof.size < 1 || loaded.proof.size > oneShotLimit) {
      return { status: "not_uploaded", reason: "invalid_asset" };
    }
    // Copy the bytes before awaiting the reservation. Hash the same immutable snapshot that will be sent.
    bytes = new Uint8Array(loaded.bytes).buffer;
    proof = { ...loaded.proof };
    if (createHash("sha256").update(new Uint8Array(bytes)).digest("hex") !== proof.sha256) {
      return { status: "not_uploaded", reason: "invalid_asset" };
    }
  } catch {
    return { status: "not_uploaded", reason: "invalid_asset" };
  }
  const claimed = await dependencies.reserveUpload({ ...selectedBinding, ...proof }).catch(() => "denied" as const);
  if (claimed !== "reserved") return { status: "not_uploaded", reason: claimed };

  const unconfirmed = { status: "receipt_unconfirmed", retryAllowed: false } as const;
  try {
    const transport = dependencies.transport ?? fetch;
    const encode = (value: string) => Buffer.from(value, "utf8").toString("base64");
    const metadata = `filename ${encode(`video.${extension[proof.mimeType]}`)},organizationId ${encode(selectedBinding.organizationId)}`;
    const response = await transport("https://uploads.buffer.com/uploads", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(90_000),
      headers: {
        Authorization: `Bearer ${apiKey}`, "Tus-Resumable": "1.0.0",
        "Content-Type": "application/offset+octet-stream", "Upload-Length": String(proof.size),
        "Upload-Metadata": metadata,
      },
      body: bytes,
    });
    if (response.status !== 201) return unconfirmed;
    const result = officialReceipt.safeParse(await response.json());
    if (!result.success || result.data.mimeType !== proof.mimeType || result.data.size !== proof.size) return unconfirmed;
    // Raw upstream response fields (e.g., URLs) are neither retained nor returned.
    const bufferAssetId = result.data.id;
    await dependencies.saveReceipt({ ...selectedBinding, ...proof, bufferAssetId });
    return { status: "uploaded", bufferAssetId };
  } catch {
    return unconfirmed;
  }
}
