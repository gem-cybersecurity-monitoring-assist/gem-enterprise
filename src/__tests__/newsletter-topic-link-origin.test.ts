import { afterEach, expect, it, vi } from "vitest";
import { getNewsletterTopicLinkOrigin, isNewsletterBrowserOriginAllowed } from "@/lib/newsletter/topic-link-origin";

afterEach(() => vi.unstubAllEnvs());

it.each(["https://private-preview.example", "http://127.0.0.1:4000", "not-an-origin", "https://www.gemcybersecurityassist.com@unrelated.example"])(
  "pins production consent links to the public GEM site instead of %s",
  (configured) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", configured);
    expect(getNewsletterTopicLinkOrigin()).toBe("https://www.gemcybersecurityassist.com");
  },
);
it("accepts canonical same-origin form posts and rejects alternate or opaque browser origins", () => {
  vi.stubEnv("NODE_ENV", "production");
  for (const [origin, allowed] of [[undefined, true], ["https://www.gemcybersecurityassist.com", true],
    ["https://gemcybersecurityassist.com", false], ["https://example.invalid", false], ["null", false]] as const) {
    const request = new Request("https://request-host.invalid/", {headers: origin === undefined ? {} : {origin}});
    expect(isNewsletterBrowserOriginAllowed(request)).toBe(allowed);
  }
});
