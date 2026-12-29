import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const query = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ db: { $queryRaw: query } }));
import { catalogDeliveryConfig, deliverCatalogEmail } from "@/lib/newsletter/catalog-delivery";
import { GET, POST } from "@/app/api/newsletter/catalog-unsubscribe/route";

const url = "https://www.gemcybersecurityassist.com/api/newsletter/catalog-unsubscribe?token=" + "a".repeat(43);
const reply = "editor@example.test";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  query.mockReset();
});

describe("Catalog pilot safety", () => {
  it("requires a separate key, explicit opt-in to a single campaign, and a small bound", () => {
    vi.stubEnv("GEM_CATALOG_BROADCAST_ENABLED", "true");
    vi.stubEnv("GEM_CATALOG_BROADCAST_CAMPAIGN_ID", "draft-fixture");
    vi.stubEnv("GEM_CATALOG_BROADCAST_LIMIT", "5");
    vi.stubEnv("GEM_CATALOG_UNSUBSCRIBE_SECRET", "fixture-only-link-secret-32-chars");
    vi.stubEnv("GEM_CATALOG_BROADCAST_RESEND_API_KEY", "");
    vi.stubEnv("GEM_TODAY_CONFIRMATION_RESEND_API_KEY", "fixture-confirmation-not-a-broadcast-key");
    expect(catalogDeliveryConfig("Sample mailing address", reply)).toBeNull();
    vi.stubEnv("GEM_CATALOG_BROADCAST_RESEND_API_KEY", "fixture-broadcast-key");
    expect(catalogDeliveryConfig("Sample mailing address", reply)).toMatchObject({ limit: 5, authorizedCampaign: "draft-fixture" });
    vi.stubEnv("GEM_CATALOG_BROADCAST_LIMIT", "26");
    expect(catalogDeliveryConfig("Sample mailing address", reply)).toBeNull();
  });

  it("never unsubscribes on GET and accepts a validated one-click POST", async () => {
    const read = GET(new NextRequest(url));
    expect(read.status).toBe(200);
    expect(read.headers.get("referrer-policy")).toBe("no-referrer");
    expect(query).not.toHaveBeenCalled();

    const invalid = await POST(new NextRequest(url, { method: "POST", body: "not a form" }));
    expect(invalid.status).toBe(400);
    expect(query).not.toHaveBeenCalled();

    query.mockResolvedValue([{ handled: 1 }]);
    const posted = await POST(new NextRequest(url, {
      method: "POST",
      body: new URLSearchParams({ "List-Unsubscribe": "One-Click" }),
    }));
    expect(posted.status).toBe(200);
    expect(query).toHaveBeenCalledExactlyOnceWith(
      expect.arrayContaining([expect.stringContaining("gem_catalog_api.unsubscribe")]),
      expect.stringMatching(/^[a-f0-9]{64}$/),
    );
  });

  it("sends a pinned provider request with one-click headers in a mocked network only", async () => {
    const fakeFetch = vi.fn().mockResolvedValue(Response.json({ id: "synthetic-provider-receipt" }));
    vi.stubGlobal("fetch", fakeFetch);
    const receipt = await deliverCatalogEmail(
      { key: "fixture-key", linkSecret: "fixture-secret", limit: 4, authorizedCampaign: "draft-fixture" },
      "catalog/idempotency-fixture",
      { to: "reader@example.test", replyTo: reply, subject: "Test subject", html: "<p>Preview</p>", text: "Preview", unsubscribe: url },
    );
    expect(receipt).toBe("synthetic-provider-receipt");
    const [destination, init] = fakeFetch.mock.calls[0];
    expect(destination).toBe("https://api.resend.com/emails");
    expect(init.redirect).toBe("error");
    expect(init.headers["Idempotency-Key"]).toBe("catalog/idempotency-fixture");
    expect(JSON.parse(init.body)).toMatchObject({
      from: "GEM Today <updates@news.gemcybersecurityassist.com>",
      to: ["reader@example.test"],
      headers: { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
  });
});
