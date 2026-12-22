"use client";

import { useParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { renderGemCampaignEmail } from "@/lib/email/gemCampaignTemplate";

type Fields = { title: string; subject: string; body: string };
const style = "w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white";

export default function EditNewsletterDraft() {
  const { id } = useParams<{ id: string }>();
  const [draft, setDraft] = useState<Fields | null>(null);
  const [version, setVersion] = useState("");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const endpoint = `/api/admin/campaigns/${encodeURIComponent(id)}`;
  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("This newsletter draft is unavailable.");
        const { campaign } = await res.json();
        setDraft({ title: campaign.title, subject: campaign.subject, body: campaign.body });
        setVersion(campaign.updatedAt);
      })
      .catch((error: Error) => { if (error.name !== "AbortError") setResult(error.message); });
    return () => controller.abort();
  }, [endpoint]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult("");
    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, expectedUpdatedAt: version }),
      });
      if (res.status === 409) throw new Error("This draft changed elsewhere. Reload before saving again.");
      if (!res.ok) throw new Error("Draft not saved. Check the fields and try again.");
      const { campaign } = await res.json();
      setVersion(campaign.updatedAt);
      setResult("Draft saved. Nothing was sent.");
    } catch (error) {
      setResult(error instanceof Error ? error.message : "Draft not saved.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="mx-auto max-w-4xl space-y-5 px-4 py-8 text-white">
    <Link href="/app/admin/campaigns" className="text-sm text-cyan-300">Back to Campaigns</Link>
    <h1 className="text-2xl font-bold">Edit GEM newsletter draft</h1>
    {result && <p role="status">{result}</p>}
    {draft && <>
      <form onSubmit={save} className="space-y-4">
        <label className="block">Internal title<input className={style} required maxLength={200} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
        <label className="block">Subject<input className={style} required maxLength={200} value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} /></label>
        <label className="block">Content<textarea className={style} required maxLength={100000} rows={10} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></label>
        <button className="rounded-lg bg-cyan-400 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50" disabled={busy}>{busy ? "Saving…" : "Save draft"}</button>
      </form>
      <iframe title="GEM-branded email preview" sandbox="" srcDoc={renderGemCampaignEmail(draft).html} className="h-[30rem] w-full rounded-lg bg-white" />
    </>}
  </main>;
}
