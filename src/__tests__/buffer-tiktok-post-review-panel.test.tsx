// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BufferPostReviewPreview } from "@/components/tokmetric/BufferPostReviewPreview";

const asset = { id: "asset", checksum: "a".repeat(64) };
const handle = "@approved.account";
const dueAt = "2030-01-02T13:25:00.000Z";
const data = { handle, dueAt, fileName: "private.mp4", sha256: asset.checksum, caption: "Exact saved caption",
  reviewHash: "c".repeat(64), status: "preview_only", approved: false, scheduled: false };
const draw = () => render(<BufferPostReviewPreview contentId="content" contentVersionId="version" handle={handle} asset={asset} />);

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("GEM Video Studio exact post review", () => {
  it("shows the returned video, caption, destination and UTC time and clears the review when the time changes", async () => {
    const fetch = vi.fn(async () => Response.json({ ok: true, data }));
    vi.stubGlobal("fetch", fetch);
    draw();
    const input = screen.getByLabelText("Proposed posting date and time (UTC)");
    expect(screen.queryByLabelText("Exact post preview")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "2030-01-02T13:25" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview exact post" }));
    const review = await screen.findByLabelText("Exact post preview");
    for (const item of [handle, data.fileName, asset.checksum, data.caption, dueAt, "Not approved for scheduling"]) {
      expect(review.textContent).toContain(item);
    }
    expect(fetch).toHaveBeenCalledWith("/api/tokmetric/publishing/buffer-post-review", expect.objectContaining({
      method: "POST", body: JSON.stringify({ contentId: "content", contentVersionId: "version", mediaAssetId: asset.id, sha256: asset.checksum, dueAt }),
    }));
    expect(screen.queryByRole("button", { name: /^(schedule|publish|approve)/i })).toBeNull();
    fireEvent.change(input, { target: { value: "2030-01-02T13:26" } });
    expect(screen.queryByLabelText("Exact post preview")).toBeNull();
  });

  it("refuses a response for a different TikTok account or one claiming scheduling", async () => {
    const fetch = vi.fn(async () => Response.json({ ok: true, data: { ...data, handle: "@wrong", scheduled: true } }));
    vi.stubGlobal("fetch", fetch);
    draw();
    fireEvent.change(screen.getByLabelText("Proposed posting date and time (UTC)"), { target: { value: "2030-01-02T13:25" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview exact post" }));
    expect(await screen.findByText(/No review was created/)).toBeTruthy();
    expect(screen.queryByLabelText("Exact post preview")).toBeNull();
  });
});
