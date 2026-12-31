import { describe, expect, it } from "vitest";
import { buildCreatorAuthorizationUrl, creatorAuthorizationReadiness, validateCreatorTokenGrant } from "@/lib/tokmetric/shop/creator-readiness";

const env = {
  TIKTOK_SHOP_CREATOR_OAUTH_ENABLED: "true",
  TIKTOK_SHOP_CREATOR_API_ACCESS_APPROVED: "true",
  TIKTOK_SHOP_APP_KEY: "synthetic-app-key",
  TIKTOK_SHOP_APP_SECRET: "synthetic-secret",
  TIKTOK_SHOP_REDIRECT_URI: "https://example.test/callback",
  TOKMETRIC_TOKEN_ENCRYPTION_KEY: "synthetic-key-for-fixture",
  TIKTOK_SHOP_CREATOR_PROFILE_SCOPE: "fixture.creator.profile",
};
const token = {
  access_token: "synthetic-access", refresh_token: "synthetic-refresh",
  open_id: "synthetic-creator", user_type: 1,
  granted_scopes: ["fixture.creator.profile"],
  access_token_expire_in: 1800000000, refresh_token_expire_in: 1900000000,
};

describe("TikTok Shop Creator readiness (synthetic; no provider calls)", () => {
  it("does not treat Seller approval as Creator approval", () => {
    const { TIKTOK_SHOP_CREATOR_API_ACCESS_APPROVED: ignored, ...unapproved } = env;
    expect(ignored).toBe("true");
    expect(creatorAuthorizationReadiness({ ...unapproved, TIKTOK_SHOP_API_ACCESS_APPROVED: "true" })).toMatchObject({ok:false});
  });
  it("requires the exact approved Creator profile scope", () => {
    expect(creatorAuthorizationReadiness({...env, TIKTOK_SHOP_CREATOR_PROFILE_SCOPE:""}).ok).toBe(false);
  });
  it("builds the official Creator route with no seller ID or secret", () => {
    const url = buildCreatorAuthorizationUrl("signed-state", env);
    expect(url.origin + url.pathname).toBe("https://shop.tiktok.com/alliance/creator/auth");
    expect(url.searchParams.get("app_key")).toBe(env.TIKTOK_SHOP_APP_KEY);
    expect(url.searchParams.get("state")).toBe("signed-state");
    expect(url.searchParams.has("service_id")).toBe(false);
    expect(url.href).not.toContain(env.TIKTOK_SHOP_APP_SECRET);
  });
  it("refuses to start without state or explicit approval", () => {
    expect(() => buildCreatorAuthorizationUrl("", env)).toThrow();
    expect(() => buildCreatorAuthorizationUrl("signed-state", {...env, TIKTOK_SHOP_CREATOR_API_ACCESS_APPROVED:"false"})).toThrow();
  });
  it("accepts only the granted Creator identity and read scope", () => {
    expect(validateCreatorTokenGrant(token, "fixture.creator.profile").open_id).toBe("synthetic-creator");
    for (const wrong of [0, 3, undefined]) {
      expect(() => validateCreatorTokenGrant({...token,user_type:wrong}, "fixture.creator.profile")).toThrow();
    }
  });
  it("rejects partial permission and missing identity", () => {
    expect(() => validateCreatorTokenGrant({...token, granted_scopes:[]}, "fixture.creator.profile")).toThrow();
    expect(() => validateCreatorTokenGrant({...token, open_id:""}, "fixture.creator.profile")).toThrow();
  });
});
