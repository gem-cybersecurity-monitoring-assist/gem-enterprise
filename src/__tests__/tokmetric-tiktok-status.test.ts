import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/tokmetric/security", () => ({
  TokMetricError: class extends Error {
    constructor(readonly status: number, readonly code: string, message: string) {
      super(message);
    }
  },
}));

import { fetchTikTokPublishStatus } from "@/lib/tokmetric/publishing/tiktok";

function statusResponse(status: string, fields = "") {
  const fetch = vi.fn(async () => new Response(
    `{"data":{"status":"${status}"${fields}},"error":{"code":"ok"}}`,
  ));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe("TikTok Direct Post delivery status", () => {
  it.each(["SEND_TO_USER_INBOX", "PROCESSING_UPLOAD", "PROCESSING_DOWNLOAD", "NOT_PUBLISH_COMPLETE", "PUBLISHED_UNKNOWN", "RETRY_AFTER_FAILURE"])(
    "does not confirm delivery or expose post IDs for %s",
    async status => {
      statusResponse(status, ',"publicaly_available_post_id":[7358567111564565766]');
      await expect(fetchTikTokPublishStatus("fixture", "receipt")).resolves.toMatchObject({
        status, isFinal: false, succeeded: false, publiclyAvailablePostIds: [],
      });
    },
  );

  it("confirms private delivery without claiming public visibility", async () => {
    statusResponse("PUBLISH_COMPLETE");
    await expect(fetchTikTokPublishStatus("fixture", "receipt")).resolves.toMatchObject({
      isFinal: true, succeeded: true, publiclyAvailablePostIds: [],
    });
  });

  it("preserves exact public post IDs without rounding and deduplicates both response fields", async () => {
    const fetch = statusResponse("PUBLISH_COMPLETE",
      ',"publicaly_available_post_id":[7358567111564565766],"publicly_available_post_id":["7358567111564565766",135],"uploaded_bytes":75');
    await expect(fetchTikTokPublishStatus("fixture", "receipt")).resolves.toMatchObject({
      isFinal: true, succeeded: true, publiclyAvailablePostIds: ["7358567111564565766", "135"], uploadedBytes: 75,
    });
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith("https://open.tiktokapis.com/v2/post/publish/status/fetch/",
      expect.objectContaining({ body: '{"publish_id":"receipt"}' }));
  });

  it("fails closed on a malformed public post ID", async () => {
    statusResponse("PUBLISH_COMPLETE", ',"publicaly_available_post_id":[7.35e18]');
    await expect(fetchTikTokPublishStatus("fixture", "receipt")).rejects.toMatchObject({ code: "TIKTOK_INVALID_RESPONSE" });
  });

  it("reports an exact FAILED status without confirming delivery", async () => {
    statusResponse("FAILED", ',"fail_reason":"auth_removed"');
    await expect(fetchTikTokPublishStatus("fixture", "receipt")).resolves.toMatchObject({
      isFinal: true, succeeded: false, failReason: "auth_removed", publiclyAvailablePostIds: [],
    });
  });
});
