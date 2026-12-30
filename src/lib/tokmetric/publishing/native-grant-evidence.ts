import { decryptCredential } from "@/lib/tokmetric/oauth/crypto";
import type { TikTokEnvironment } from "@/lib/tokmetric/oauth/config";

type GrantRow = {
  externalAccountId: string | null;
  grantedScopes: string[];
  secretRef: string;
  expiresAt: Date | null;
};

/** Validate persisted evidence, not current provider authorization. Fail closed. */
export function validateStoredNativeGrant(row: GrantRow, environment: TikTokEnvironment): boolean {
  const minimumExpiry = Date.now() + 60_000;
  if (!row.externalAccountId?.trim() || row.externalAccountId === "default" ||
      !row.grantedScopes.includes("video.publish") ||
      !row.expiresAt || !(row.expiresAt.getTime() > minimumExpiry)) return false;
  try {
    const credential = decryptCredential<Record<string, unknown>>(row.secretRef);
    return credential.provider === "TIKTOK_CONTENT_POSTING_API" &&
      credential.environment === environment &&
      credential.externalAccountId === row.externalAccountId &&
      typeof credential.accessToken === "string" && credential.accessToken.trim().length > 0 &&
      Array.isArray(credential.grantedScopes) &&
      credential.grantedScopes.every(scope => typeof scope === "string") &&
      credential.grantedScopes.includes("video.publish") &&
      typeof credential.expiresAt === "string" &&
      Date.parse(credential.expiresAt) > minimumExpiry;
  } catch {
    return false;
  }
}
