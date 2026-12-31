import { z } from "zod";

/**
 * Creator authorization is intentionally separate from Seller authorization.
 * The caller must establish a signed, single-use workspace-bound OAuth state.
 * This helper does not enable a provider grant or persist credentials.
 */
export const creatorTokenSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  open_id: z.string().min(1),
  user_type: z.literal(1),
  granted_scopes: z.array(z.string().min(1)),
  access_token_expire_in: z.number().int().positive(),
  refresh_token_expire_in: z.number().int().positive(),
});

export function creatorAuthorizationReadiness(env: NodeJS.ProcessEnv = process.env) {
  const appKey = env.TIKTOK_SHOP_APP_KEY?.trim() || "";
  const profileScope = env.TIKTOK_SHOP_CREATOR_PROFILE_SCOPE?.trim() || "";
  const missing = [
    ...(env.TIKTOK_SHOP_CREATOR_OAUTH_ENABLED !== "true" ? ["TIKTOK_SHOP_CREATOR_OAUTH_ENABLED"] : []),
    ...(env.TIKTOK_SHOP_CREATOR_API_ACCESS_APPROVED !== "true" ? ["TIKTOK_SHOP_CREATOR_API_ACCESS_APPROVED"] : []),
    ...(!appKey ? ["TIKTOK_SHOP_APP_KEY"] : []),
    ...(!env.TIKTOK_SHOP_APP_SECRET?.trim() ? ["TIKTOK_SHOP_APP_SECRET"] : []),
    ...(!env.TIKTOK_SHOP_REDIRECT_URI?.trim() ? ["TIKTOK_SHOP_REDIRECT_URI"] : []),
    ...(!env.TOKMETRIC_TOKEN_ENCRYPTION_KEY?.trim() ? ["TOKMETRIC_TOKEN_ENCRYPTION_KEY"] : []),
    ...(!profileScope ? ["TIKTOK_SHOP_CREATOR_PROFILE_SCOPE"] : []),
  ];
  return { ok: missing.length === 0, missing, appKey, profileScope };
}

export function buildCreatorAuthorizationUrl(signedState: string, env: NodeJS.ProcessEnv = process.env) {
  const readiness = creatorAuthorizationReadiness(env);
  if (!readiness.ok) throw new Error("TikTok Shop creator authorization is not configured.");
  if (!signedState.trim()) throw new Error("Creator authorization requires signed state.");
  const url = new URL("https://shop.tiktok.com/alliance/creator/auth");
  url.searchParams.set("app_key", readiness.appKey);
  url.searchParams.set("state", signedState);
  return url;
}

export function validateCreatorTokenGrant(payload: unknown, requiredScope: string) {
  const token = creatorTokenSchema.parse(payload);
  if (!requiredScope.trim() || !token.granted_scopes.includes(requiredScope)) {
    throw new Error("TikTok Shop creator profile permission was not granted.");
  }
  return token;
}
