import type { TikTokApprovedVideoAsset, TikTokVideoSource } from "./types";

/** A private storage API reference is never a public TikTok pull URL. */
export function isPrivateRenderStorageUrl(url: URL): boolean {
  const path = url.pathname.toLowerCase();
  return path.startsWith("/storage/v1/object/") &&
    !path.startsWith("/storage/v1/object/public/");
}

export function isVerifiedManagedVideoUrl(raw: string, verifiedHosts: readonly string[]): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || url.hash ||
      isPrivateRenderStorageUrl(url)) return false;
    return verifiedHosts.some((entry) => {
      const host = entry.trim().toLowerCase();
      return Boolean(host) && (url.hostname === host || url.hostname.endsWith("." + host));
    });
  } catch {
    return false;
  }
}

/** Select the transport, not the caption, visibility, account or consent. */
export function preferredApprovedVideoSource(
  asset: Pick<TikTokApprovedVideoAsset, "storageRef"> | null | undefined,
  verifiedHosts: readonly string[],
): TikTokVideoSource {
  return asset && isVerifiedManagedVideoUrl(asset.storageRef, verifiedHosts) ? "PULL_FROM_URL" : "FILE_UPLOAD";
}
