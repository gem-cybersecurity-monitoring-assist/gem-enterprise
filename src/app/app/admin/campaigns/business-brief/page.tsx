import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlatformOwner } from "@/lib/api/auth-helpers";
import { BRIEF_PATH } from "@/lib/newsletter/businessBrief";
import { renderBusinessBriefPreview } from "@/lib/newsletter/businessBriefEmail";

export const dynamic = "force-dynamic";

export default async function BusinessBriefWorkspace() {
  const gate = await requirePlatformOwner();
  if (!gate.ok) notFound();

  const { subject, preheader, html } = renderBusinessBriefPreview({ sameDeployment: true });
  return (
    <main className="space-y-5 text-white">
      <Link href="/app/admin/campaigns" className="text-sm text-cyan-300 underline">Back to Email Campaigns</Link>
      <h1 className="text-3xl font-bold">GEM Business Brief</h1>
      <section className="space-y-2 rounded-xl border border-white/15 p-4 text-sm">
        <p className="font-semibold text-amber-300">Draft preview · Sending disabled</p>
        <p>Subject: {subject}</p>
        <p className="text-slate-300">{preheader}</p>
        <p className="text-slate-300">A dedicated newsletter sender and unsubscribe flow must be verified before subscribers can receive this issue. The existing general campaign audience is not used.</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-cyan-300">
          <Link href="/intel" className="underline">Open public GEM Intelligence</Link>
          <Link href={BRIEF_PATH} className="underline">Open the reader route on this deployment</Link>
        </div>
      </section>
      {/* Allow static story links to open a separate tab while blocking scripts, forms and top-level navigation in the preview. */}
      <iframe title="GEM Business Brief email preview" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer"
        srcDoc={html} className="h-[48rem] w-full max-w-2xl rounded-xl border border-white/15 bg-white" />
    </main>
  );
}
