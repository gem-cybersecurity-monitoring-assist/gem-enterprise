import { alignableDestination } from "@/lib/social-media/channel-routes";

export function AlignableManualCard() {
  return (
    <article id="alignable" className="scroll-mt-24 rounded-2xl border border-white/10 bg-card/75 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-semibold text-white">{alignableDestination.label}</h2>
        <span className="rounded-full border border-amber-300/25 px-2.5 py-1 text-xs text-amber-200">Manual publishing</span>
      </div>
      <p className="mt-2 text-sm leading-6 text-slate-400">
        Open Alignable to post from your business account. GEM does not connect, schedule, or publish to Alignable.
      </p>
      <a href={alignableDestination.href} className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-cyan-400/25 px-4 text-sm text-cyan-200">
        Open Alignable
      </a>
    </article>
  );
}
