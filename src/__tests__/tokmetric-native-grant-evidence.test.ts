import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encryptCredential } from "@/lib/tokmetric/oauth/crypto";
import { validateStoredNativeGrant } from "@/lib/tokmetric/publishing/native-grant-evidence";

describe("native stored grant evidence", () => {
  beforeEach(() => vi.stubEnv("TOKMETRIC_TOKEN_ENCRYPTION_KEY", "fixture-only-test-key"));
  afterEach(() => vi.unstubAllEnvs());
  function fixture(overrides: Record<string, unknown> = {}) {
    const expiresAt = new Date(Date.now() + 120_000);
    return { externalAccountId: "fixture-account", grantedScopes: ["video.publish"], expiresAt,
      secretRef: encryptCredential({ provider: "TIKTOK_CONTENT_POSTING_API", environment: "sandbox",
        externalAccountId: "fixture-account", accessToken: "fixture-token", grantedScopes: ["video.publish"],
        expiresAt: expiresAt.toISOString(), ...overrides }) };
  }
  it("accepts only matching, fresh, encrypted persisted evidence", () => {
    expect(validateStoredNativeGrant(fixture(), "sandbox")).toBe(true);
  });
  it.each([
    { environment: "production" }, { externalAccountId: "other" }, { provider: "TIKTOK_LOGIN_KIT" },
    { accessToken: "" }, { grantedScopes: ["video.upload"] }, { grantedScopes: [3, "video.publish"] },
    { expiresAt: "invalid" }, { expiresAt: "2000-01-01T00:00:00Z" }, { expiresAt: null },
  ])("rejects invalid encrypted payload %j", overrides => {
    expect(validateStoredNativeGrant(fixture(overrides), "sandbox")).toBe(false);
  });
  it("rejects stale reference, missing connector scope, default account and malformed ciphertext", () => {
    const row = fixture();
    for (const bad of [{...row, expiresAt: null}, {...row, expiresAt: new Date(0)},
      {...row, grantedScopes: []}, {...row, externalAccountId: "default"}, {...row, secretRef: "malformed"}]) {
      expect(validateStoredNativeGrant(bad, "sandbox")).toBe(false);
    }
  });
});
