import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getVisibleGeneralNewsletterTopics, isCatalogNewsletterPageOpen } from "@/lib/newsletter/topic-availability";

describe("newsletter form availability", () => {
  beforeEach(() => {
    vi.stubEnv("GEM_TODAY_TOPIC_SIGNUP_ENABLED", "1");
    vi.stubEnv("GEM_TODAY_TOPIC_UNSUBSCRIBE_ENABLED", "1");
    vi.stubEnv("GEM_CATALOG_NEWSLETTER_ENABLED", "1");
    vi.stubEnv("GEM_CATALOG_NEWSLETTER_EXCLUSIVE", "");
    vi.stubEnv("GEM_TODAY_GENERAL_OPEN_TOPICS", "business-security");
    vi.stubEnv("GEM_TODAY_CONFIRMATION_RESEND_API_KEY", "mock-only");
    vi.stubEnv("NEWSLETTER_PRIVACY_SALT", "x".repeat(32));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("exposes only the configured topics with confirmation and unsubscribe configured", () => {
    expect(isCatalogNewsletterPageOpen()).toBe(true);
    expect(getVisibleGeneralNewsletterTopics()).toEqual(["business-security"]);
  });

  it.each([
    ["GEM_TODAY_TOPIC_SIGNUP_ENABLED", "0"],
    ["GEM_TODAY_TOPIC_UNSUBSCRIBE_ENABLED", "0"],
    ["GEM_TODAY_CONFIRMATION_RESEND_API_KEY", " "],
    ["NEWSLETTER_PRIVACY_SALT", "x".repeat(31)],
  ])("does not show the new opt-in forms when %s is not configured", (name, value) => {
    vi.stubEnv(name, value);
    expect(isCatalogNewsletterPageOpen()).toBe(false);
    expect(getVisibleGeneralNewsletterTopics()).toEqual([]);
  });

  it("does not open the Catalog route for a general-only release", () => {
    vi.stubEnv("GEM_CATALOG_NEWSLETTER_ENABLED", "0");
    expect(isCatalogNewsletterPageOpen()).toBe(false);
    expect(getVisibleGeneralNewsletterTopics()).toEqual(["business-security"]);
  });
});
