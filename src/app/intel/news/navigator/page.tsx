import type { Metadata } from "next";
import Link from "next/link";
import { CuratedNewsFeed } from "@/components/intel/CuratedNewsFeed";
import { NEWS_CATEGORIES } from "@/lib/news/catalog";
import { navigatorBriefs, navigatorPath, navigatorUrl } from "./briefs";

const title = "GEM Navigator | Daily Digital Briefing";
const description = "Follow digital assets, markets and cybersecurity in one place. Read live headlines, original GEM briefs and their sources.";
export const metadata: Metadata = {
  title, description,
  alternates: {
    canonical: navigatorPath,
    types: { "application/rss+xml": [{ url: navigatorUrl + "/feed.xml", title: "GEM Navigator briefs" }] },
  },
  openGraph: { title, description, type: "website", siteName: "GEM Navigator", url: navigatorUrl },
};

const topics = NEWS_CATEGORIES.filter(({ slug }) =>
  ["crypto", "markets", "cybersecurity", "policy"].includes(slug),
);

export default function NavigatorDailyPage() {
  return (
    <div className="bg-[#020817] text-slate-100">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-8 sm:pt-12">
        <nav aria-label="GEM paths" className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-cyan-200">
          <Link href="/intel/news" className="inline-flex min-h-11 items-center rounded underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-cyan-200">← GEM News</Link>
          <Link href="/community" className="inline-flex min-h-11 items-center rounded underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-cyan-200">GEM Community</Link>
        </nav>
        <header className="relative mt-3 overflow-hidden rounded-3xl border border-cyan-100/20 bg-[#0a192a] px-5 py-8 sm:px-10 sm:py-12">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,#1b5360,transparent_62%)] opacity-60" />
          <div className="relative max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200"><span aria-hidden="true">◇ </span> GEM Cybersecurity &amp; Monitoring Assist</p>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-white sm:text-6xl">GEM Navigator</h1>
            <p className="mt-4 max-w-2xl text-xl font-semibold text-slate-100 sm:text-2xl">What changed in digital markets and security?</p>
            <p className="mt-3 max-w-xl leading-7 text-slate-300">Start with live headlines. Then read what the developments mean and what GEM is watching next. No account needed.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#latest-headlines" className="inline-flex min-h-11 items-center rounded-lg bg-cyan-200 px-4 py-2 text-sm font-bold text-[#071324] hover:bg-cyan-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-200">See latest headlines <span className="ml-2" aria-hidden="true">↓</span></a>
              <a href="#follow" className="inline-flex min-h-11 items-center rounded-lg border border-cyan-200/40 px-4 py-2 text-sm font-semibold text-cyan-100 hover:border-cyan-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-200">Follow updates</a>
            </div>
          </div>
        </header>

        <section aria-labelledby="gem-briefs" className="mt-8">
          <h2 id="gem-briefs" className="text-2xl font-bold tracking-tight text-white">From GEM Navigator</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {navigatorBriefs.map((brief) => (
              <article key={brief.slug} className="rounded-2xl border border-white/15 bg-[#0a1525] p-5">
                <time className="text-sm text-cyan-200" dateTime={brief.date}>{brief.displayDate}</time>
                <h3 className="mt-2 text-xl font-semibold text-white">
                  <Link href={navigatorPath + "/" + brief.slug} className="rounded underline decoration-cyan-300/50 underline-offset-4 hover:text-cyan-100 focus-visible:outline-2 focus-visible:outline-cyan-200">{brief.title}</Link>
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-300">{brief.description}</p>
              </article>
            ))}
            <aside aria-labelledby="follow" className="rounded-2xl border border-cyan-200/25 bg-cyan-300/10 p-5">
              <h3 id="follow" className="scroll-mt-28 text-xl font-semibold text-white">Make it a daily stop</h3>
              <p className="mt-2 text-sm leading-6 text-slate-200">Bookmark this page for live headlines. For new GEM briefs, add the RSS feed to your news reader. No email signup required.</p>
              <a href={navigatorPath + "/feed.xml"} className="mt-2 inline-flex min-h-11 items-center rounded text-sm font-semibold text-cyan-100 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-cyan-200">Follow GEM briefs by RSS <span aria-hidden="true" className="ml-2">→</span></a>
            </aside>
          </div>
        </section>

        <section aria-labelledby="latest-headlines" className="mt-9 border-t border-white/15 pt-6">
          <h2 id="latest-headlines" className="scroll-mt-28 text-2xl font-bold tracking-tight text-white">Latest headlines</h2>
          <p className="mb-5 mt-2 text-sm leading-6 text-slate-300">From the GEM News feed. Digital assets are shown first; switch to markets, security, or policy any time. Stories are attributed to their publishers.</p>
          <CuratedNewsFeed categories={topics} initialCategory="crypto" />
        </section>
      </div>
    </div>
  );
}
