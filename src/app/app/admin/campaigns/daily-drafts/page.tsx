"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { renderGemCampaignEmail } from "@/lib/email/gemCampaignTemplate";
import type { DailyDraftPlan } from "@/lib/newsletter/daily-drafts";

type Template = DailyDraftPlan["templates"][number];
const blank = (): Template => ({ title: "", subject: "", body: "" });
const endpoint = "/api/admin/campaigns/daily-drafts";
const input = "w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white";

export default function DailyNewsletterDraftPage() {
  const [templates, setTemplates] = useState<Template[]>([blank()]);
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);
  const [workerEnabled, setWorkerEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [lastDay, setLastDay] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load the schedule. Platform Owner access is required.");
        const data = await response.json();
        setEnabled(data.plan?.enabled ?? false);
        setTemplates(data.plan?.templates ?? [blank()]);
        setLastDay(data.plan?.lastDraftDay ?? null);
        setWorkerEnabled(data.workerEnabled === true);
        setReady(true);
      })
      .catch((error: Error) => { if (error.name !== "AbortError") setNotice(error.message); });
    return () => controller.abort();
  }, []);

  const change = (index: number, name: keyof Template, value: string) =>
    setTemplates((items) => items.map((item, i) => i === index ? { ...item, [name]: value } : item));

  async function save(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    setSaving(true);
    try {
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled, templates }),
      });
      if (!response.ok) throw new Error("Schedule not saved. Check the fields and try again.");
      setNotice(enabled && workerEnabled ? "Saved. Daily draft creation is enabled." : enabled
        ? "Saved. Daily drafting is not active until the platform scheduler is enabled."
        : "Saved. Daily draft creation is paused.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Schedule not saved.");
    } finally {
      setSaving(false);
    }
  }

  const preview = templates[0];
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 text-white">
      <Link href="/app/admin/campaigns" className="text-sm text-cyan-300">Back to Campaigns</Link>
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">GEM Today draft schedule</h1>
        <p className="text-sm text-slate-300">Rotate up to ten editable templates. At 8 a.m. WAT each day, the next template becomes one editable campaign draft. This schedule never sends email.</p>
        {ready && <p className="text-sm text-slate-400">{workerEnabled ? "Platform scheduler configured." : "Platform scheduler is off."} {lastDay ? `Last draft: ${lastDay}.` : "No daily draft created yet."}</p>}
      </header>
      {notice && <p role="status" className="rounded-lg bg-slate-900 p-3">{notice}</p>}
      {ready && (
        <form onSubmit={save} className="space-y-4">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            Enable daily drafts
          </label>
          {templates.map((item, index) => (
            <fieldset key={index} className="space-y-3 rounded-xl border border-white/15 p-4">
              <legend className="px-2 font-medium">Template {index + 1}</legend>
              <label className="block text-sm">Internal title
                <input className={input} required maxLength={160} value={item.title} onChange={(e) => change(index, "title", e.target.value)} />
              </label>
              <label className="block text-sm">Subject
                <input className={input} required maxLength={200} value={item.subject} onChange={(e) => change(index, "subject", e.target.value)} />
              </label>
              <label className="block text-sm">Content
                <textarea className={input} rows={5} required maxLength={16000} value={item.body} onChange={(e) => change(index, "body", e.target.value)} />
              </label>
              {templates.length > 1 && <button type="button" className="text-sm text-rose-200" onClick={() => setTemplates((items) => items.filter((_, i) => index !== i))}>Remove template {index + 1}</button>}
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-4">
            <button type="submit" disabled={saving} className="rounded-lg bg-cyan-400 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50">{saving ? "Saving…" : "Save draft schedule"}</button>
            <button type="button" disabled={templates.length >= 10} className="rounded-lg border border-white/20 px-4 py-2 disabled:opacity-50" onClick={() => setTemplates((items) => [...items, blank()])}>Add template</button>
          </div>
        </form>
      )}
      {ready && preview?.body && <section className="space-y-2">
        <h2 className="text-lg font-semibold">Template 1 preview</h2>
        <iframe title="GEM-branded draft preview" sandbox="" srcDoc={renderGemCampaignEmail({ subject: preview.subject, body: preview.body }).html} className="h-[28rem] w-full rounded-lg bg-white" />
      </section>}
    </main>
  );
}
