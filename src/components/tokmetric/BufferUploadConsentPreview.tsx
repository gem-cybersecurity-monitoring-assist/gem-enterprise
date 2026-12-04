"use client";

import { useState } from "react";

export function BufferUploadConsentPreview({ handle, asset }: {
  handle: string;
  asset: { id: string; fileName: string; checksum: string };
}) {
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);

  async function record() {
    if (!confirmed || busy || done) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/tokmetric/publishing/buffer-upload-consent", {
        method: "POST", redirect: "error", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaAssetId: asset.id, sha256: asset.checksum, consentToTransferThisFileToBuffer: true }),
      });
      const result = await response.json();
      if (response.status !== 201 || result.ok !== true || result.data?.uploaded !== false || result.data?.scheduled !== false) {
        throw new Error("Unexpected consent result");
      }
      setDone(true);
      setMessage("Permission recorded for 15 minutes. No video was uploaded or scheduled.");
    } catch {
      setMessage("The permission could not be confirmed. No upload or scheduling was requested.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="mt-5 space-y-3 rounded-xl border border-white/15 p-4 text-sm">
      <legend className="px-1 font-semibold text-cyan-200">Buffer file-transfer preview</legend>
      <dl className="grid gap-2 text-white/75">
        <div><dt className="font-medium">TikTok destination</dt><dd>{handle} via Buffer</dd></div>
        <div><dt className="font-medium">Exact video</dt><dd className="break-all">{asset.fileName}</dd></div>
        <div><dt className="font-medium">SHA-256 fingerprint</dt><dd className="break-all font-mono text-xs">{asset.checksum}</dd></div>
      </dl>
      <p className="text-white/65">This records permission to transfer this file to Buffer only. It does not approve a caption, a posting time, or publishing.</p>
      <label className="flex items-start gap-2 text-white/80">
        <input type="checkbox" checked={confirmed} disabled={busy || done} onChange={event => setConfirmed(event.target.checked)} />
        I allow this exact video to be transferred to Buffer for this TikTok account.
      </label>
      <button type="button" disabled={!confirmed || busy || done} onClick={() => void record()}
        className="rounded-lg border border-cyan-300/30 px-3 py-2 font-semibold text-cyan-100 disabled:opacity-40">
        {busy ? "Recording…" : "Record file-transfer permission"}
      </button>
      <p role="status" className="text-white/75">{message}</p>
    </fieldset>
  );
}
