import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { sanitizePathSegment } from "@/lib/video/worker-runtime/outputs";
import type { createBufferUploadConsentCheck } from "./tiktok-upload-consent";

const maxBufferedBytes = 32 * 1024 * 1024;
const mimeTypes = ["video/mp4", "video/quicktime", "video/webm"] as const;
type Mime = typeof mimeTypes[number];
type Target = { workspaceId: string; organizationId: string; mediaAssetId: string; authorizationId: string };
type RenderObject = {
  renderJobId: string; contentId: string; storageRef: string; fileName: string;
  mimeType: string; size: number; sha256: string;
};
type Options = {
  database: PrismaClient;
  workspaceId: string;
  organizationId: string;
  actorId: string;
  storageOrigin: string;
  storageBucket: string;
  storagePrefix: string;
  storageApiKey: string;
  storageReadToken: string;
  checkConsent: ReturnType<typeof createBufferUploadConsentCheck>;
  transport?: typeof fetch;
};
const isMime = (value: string): value is Mime => mimeTypes.some(mime => mime === value);

export function getVerifiedPrivateVideoUrl(
  origin: string, bucket: string, prefix: string, workspaceId: string, entry: RenderObject,
) {
  if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(origin) ||
      !/^[a-z0-9][a-z0-9_-]{0,62}$/.test(bucket) ||
      !/^[a-f0-9]{64}$/.test(entry.sha256)) return null;
  try {
    const safe = [prefix, workspaceId, entry.contentId, entry.renderJobId].map(sanitizePathSegment);
    const leaf = `${entry.sha256}-${sanitizePathSegment(entry.fileName)}`;
    const key = [bucket, ...safe, leaf].map(encodeURIComponent).join("/");
    // Exact trusted render-worker object, not a public, signed, or arbitrary URL.
    if (entry.storageRef !== `${origin}/storage/v1/object/${key}`) return null;
    return `${origin}/storage/v1/object/authenticated/${key}`;
  } catch {
    return null;
  }
}

async function fetchExactVideo(url: string, proof: { size: number; sha256: string; mimeType: Mime }, options: Options) {
  const response = await (options.transport ?? fetch)(url, {
    method: "GET", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(25_000),
    headers: { Authorization: `Bearer ${options.storageReadToken}`, apikey: options.storageApiKey },
  });
  if (response.status !== 200 || !response.body ||
      Number(response.headers.get("content-length")) !== proof.size ||
      response.headers.get("content-type")?.split(";")[0]?.trim() !== proof.mimeType) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }
  const reader = response.body.getReader();
  const bytes = new Uint8Array(proof.size);
  let offset = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      if (offset + part.value.byteLength > bytes.byteLength) return null;
      bytes.set(part.value, offset);
      offset += part.value.byteLength;
    }
    return offset === bytes.length && createHash("sha256").update(bytes).digest("hex") === proof.sha256 ? bytes : null;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

/** Closed-until-routed loader. Credentials are only sent to the exact authorized Storage origin. */
export function createBufferPrivateVideoLoader(options: Options) {
  return async (target: Target, maxBytes: number) => {
    if (target.workspaceId !== options.workspaceId || target.organizationId !== options.organizationId ||
        !options.storageApiKey || !options.storageReadToken || !Number.isSafeInteger(maxBytes) || maxBytes < 1) return null;
    try {
      const checked = await options.database.$transaction(async tx => {
        const asset = await tx.mediaAsset.findFirst({
          where: { id: target.mediaAssetId, workspaceId: options.workspaceId, ownerId: options.actorId },
          select: { metadata: true, checksum: true, fileSize: true, mimeType: true, storageRef: true },
        });
        if (!asset || !isMime(asset.mimeType) || asset.fileSize < 1 ||
            asset.fileSize > Math.min(maxBytes, maxBufferedBytes) || !/^[a-f0-9]{64}$/.test(asset.checksum)) return null;
        const metadata = asset.metadata as { verifiedUploadId?: unknown; renderJobId?: unknown } | null;
        if (typeof metadata?.verifiedUploadId !== "string" || typeof metadata?.renderJobId !== "string") return null;
        const proof = { sha256: asset.checksum, size: asset.fileSize, mimeType: asset.mimeType };
        if (!await options.checkConsent(tx, { ...target, ...proof })) return null;
        const matches = await tx.$queryRaw<RenderObject[]>(Prisma.sql`
          SELECT j.id AS "renderJobId", j.content_id AS "contentId", u.storage_ref AS "storageRef",
            u.file_name AS "fileName", u.mime_type AS "mimeType",
            u.file_size::int AS "size", u.checksum_sha256 AS "sha256"
          FROM video_render_uploads AS u
          JOIN video_render_jobs AS j ON j.id = u.render_job_id
          WHERE u.id = ${metadata.verifiedUploadId} AND j.id = ${metadata.renderJobId}
            AND j.workspace_id = ${options.workspaceId} AND j.state = 'COMPLETED'
            AND u.safe_metadata->>'provider' = 'trusted-render-worker'
            AND u.safe_metadata->>'authenticatedStorageVerification' = 'true'
          LIMIT 2`);
        const entry = matches[0];
        if (matches.length !== 1 || !entry || entry.storageRef !== asset.storageRef || entry.sha256 !== proof.sha256 ||
            entry.mimeType !== proof.mimeType || entry.size !== proof.size) return null;
        const url = getVerifiedPrivateVideoUrl(options.storageOrigin, options.storageBucket, options.storagePrefix, options.workspaceId, entry);
        return url ? { url, proof } : null;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
      if (!checked) return null;
      const bytes = await fetchExactVideo(checked.url, checked.proof, options);
      return bytes ? { bytes, proof: checked.proof } : null;
    } catch {
      return null;
    }
  };
}
