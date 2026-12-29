import { getNewsletterAppUrl } from "./subscription";

const PUBLIC_ORIGIN = "https://www.gemcybersecurityassist.com";

// Subscriber links must never inherit a private preview URL or a request header.
// Local functional tests may use an isolated HTTP loopback with fake transport.
export function getNewsletterTopicLinkOrigin(): string {
  if (process.env.NODE_ENV === "test" || process.env.NODE_ENV === "development") {
    try {
      const url = new URL(getNewsletterAppUrl());
      if (url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
          !url.username && !url.password) return url.origin;
    } catch {
      // An invalid general app URL is not a subscriber link origin.
    }
  }
  return PUBLIC_ORIGIN;
}

export function isNewsletterBrowserOriginAllowed(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin === null || origin === getNewsletterTopicLinkOrigin();
}
