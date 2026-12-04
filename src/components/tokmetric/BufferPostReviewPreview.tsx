"use client";

import { useState } from "react";

type Review = {
  handle: string; fileName: string; sha256: string; caption: string; dueAt: string; reviewHash: string;
};

export function BufferPostReviewPreview({ contentId, contentVersionId, handle, asset }: {
  contentId: string; contentVersionId: string; handle: string; asset: { id: string; checksum: string };
}) {
  const [timeUtc, setTimeUtc] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function preview() {
    if (busy || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(timeUtc)) return;
    setReview(null);
    setMessage("");
    setBusy(true);
    try {
      const dueAt = `${timeUtc}:00.000Z`;
      const response = await fetch("/api/tokmetric/publishing/buffer-post-review", {
        method: "POST", redirect: "error", cache: "no-store", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentId, contentVersionId, mediaAssetId: asset.id, sha256: asset.checksum, dueAt }),
      });
      const result = await response.json();
      const details = result.data;
      if (!response.ok || result.ok !== true || details?.status !== "preview_only" ||
          details.approved !== false || details.scheduled !== false || details.sha256 !== asset.checksum ||
          details.handle !== handle || details.dueAt !== dueAt ||
          typeof details.fileName !== "string" || typeof details.caption !== "string" ||
          typeof details.reviewHash !== "string" || !/^[a-f0-9]{64}$/.test(details.reviewHash)) throw new Error("Unverified preview");
      setReview(details);
    } catch {
      setMessage("No review was created. Check that the approved video is current, you have access, and the UTC time is within 30 days.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="mt-5 space-y-3 rounded-xl border border-white/15 p-4 text-sm">
      <legend className="px-1 font-semibold text-cyan-200">Review the TikTok post</legend>
      <p className="text-white/75">Preview for {handle} via Buffer. Nothing here uploads, approves, or schedules a post.</p>
      <label className="block">
        <span className="block text-white/80">Proposed posting date and time (UTC)</span>
        <input type="datetime-local" value={timeUtc} disabled={busy} onChange={event => {
          setTimeUtc(event.target.value); setReview(null); setMessage("");
        }} className="mt-1 rounded-lg border border-white/20 bg-[#091019] p-2" />
      </label>
      <button type="button" disabled={!timeUtc || busy} onClick={() => void preview()}
        className="rounded-lg border border-cyan-300/30 px-3 py-2 font-semibold text-cyan-100 disabled:opacity-40">
        {busy ? "Checking…" : "Preview exact post"}
      </button>
      {review && (
        <dl aria-label="Exact post preview" className="space-y-2 rounded-lg bg-white/5 p-3 text-white/85">
          <div><dt className="font-medium">TikTok account</dt><dd>{review.handle}</dd></div>
          <div><dt className="font-medium">Video</dt><dd className="break-all">{review.fileName}</dd></div>
          <div><dt className="font-medium">Video fingerprint</dt><dd className="break-all font-mono text-xs">{review.sha256}</dd></div>
          <div><dt className="font-medium">Caption from the approved video version</dt><dd className="whitespace-pre-wrap break-words">{review.caption || "(No caption)"}</dd></div>
          <div><dt className="font-medium">Proposed time (UTC)</dt><dd><time dateTime={review.dueAt}>{review.dueAt}</time></dd></div>
          <div><dt className="font-medium">Status</dt><dd>Review only. Not approved for scheduling.</dd></div>
        </dl>
      )}
      <p role="status" className="text-white/75">{message}</p>
    </fieldset>
  );
}
