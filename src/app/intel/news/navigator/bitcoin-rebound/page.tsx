import type { Metadata } from "next";
import Link from "next/link";

const title = "Bitcoin bounced. What would confirm the recovery?";
const description = "What Bitcoin ETF flows, trading costs, and the U.S. encryption advisory tell us about the December 2026 rebound.";
const path = "/intel/news/navigator/bitcoin-rebound";
const url = "https://www.gemcybersecurityassist.com" + path;
const shareImage = "https://www.gemcybersecurityassist.com/images/navigator/bitcoin-rebound.jpg";
const imageAlt = "GEM Navigator: Bitcoin bounced. What would confirm the recovery?";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: path },
  openGraph: {
    title, description, url, type: "article", siteName: "GEM Navigator",
    publishedTime: "2026-12-13T00:00:00Z",
    images: [{ url: shareImage, width: 1200, height: 630, alt: imageAlt }],
  },
  twitter: { card: "summary_large_image", title, description, images: [{ url: shareImage, alt: imageAlt }] },
};

const sources = [
  ["Farside Investors", "U.S. spot Bitcoin ETF flows", "https://farside.co.uk/bitcoin-etf-flow-all-data/"],
  ["National Security Agency", "Dec. 2 advisory on post-quantum security", "https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/NSA-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/"],
  ["Joint U.S. statement", "Cryptography and critical infrastructure (PDF)", "https://www.whitehouse.gov/wp-content/uploads/2026/12/Encryption-Statement.pdf"],
] as const;

const sections = [
  ["us-warning", "What the U.S. warning said"],
  ["what-to-watch", "Three signals to watch"],
  ["before-risking-more", "Before risking more"],
  ["sources", "Sources"],
] as const;

const watch = [
  ["ETF flows", "Do inflows persist across several trading sessions?"],
  ["Market depth", "When Bitcoin dips, are there still enough buy orders near the market price?"],
  ["Trading costs", "Does the cost of entering and exiting stay manageable?"],
] as const;

export default function BitcoinReboundBrief() {
  return (
    <div className="bg-[#020817] text-slate-100">
      <article className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-8 sm:pt-12">
        <Link href="/intel/news/navigator" className="inline-flex min-h-11 items-center gap-2 rounded text-sm font-semibold text-cyan-200 underline decoration-cyan-300/50 underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-200">
          <span aria-hidden="true">←</span> GEM Navigator
        </Link>
        <header className="relative mt-3 overflow-hidden rounded-3xl border border-cyan-100/20 bg-[#0a192a] px-5 py-7 sm:px-10 sm:py-11 lg:px-12">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,#1b5360,transparent_62%)] opacity-60" />
          <div className="relative grid gap-8 lg:grid-cols-[1.35fr_0.85fr] lg:items-center">
            <div className="min-w-0">
              <div className="flex items-center gap-3 text-[0.7rem] font-bold uppercase tracking-[0.2em] text-cyan-200">
                <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg border border-cyan-100/25 bg-cyan-100/10 text-sm">◇</span>
                GEM Navigator <span aria-hidden="true" className="text-cyan-200/50">/</span> Markets
              </div>
              <p className="mt-5 flex flex-wrap gap-x-3 text-sm text-slate-300">
                <time dateTime="2026-12-13">December 13, 2026</time><span aria-hidden="true">·</span><span>2 min read</span>
              </p>
              <h1 className="mt-4 max-w-[18ch] text-balance text-[clamp(2.15rem,6vw,4rem)] font-extrabold leading-[1.06] tracking-tight text-white">{title}</h1>
              <p className="mt-5 max-w-xl text-pretty text-base leading-7 text-slate-200 sm:text-lg">
                U.S. spot Bitcoin ETFs turned positive for the week, but Friday’s outflow showed demand was still uneven. Here’s what would make the rebound more convincing.
              </p>
            </div>
            <figure aria-labelledby="flow-caption" className="m-0 min-w-0 rounded-2xl border border-white/15 bg-[#071324] p-4 sm:p-5">
              <figcaption id="flow-caption" className="text-xs font-bold uppercase tracking-[0.15em] text-slate-300">U.S. spot Bitcoin ETF flows</figcaption>
              <dl className="mt-4 space-y-4">
                <div>
                  <dt className="text-sm text-slate-300">Dec. 7–11 · full week</dt>
                  <dd className="mt-1 text-3xl font-bold tabular-nums text-cyan-200">+$571M</dd>
                  <div aria-hidden="true" className="mt-2 h-1.5 rounded-full bg-cyan-300" />
                </div>
                <div>
                  <dt className="text-sm text-slate-300">Dec. 11 · Friday alone</dt>
                  <dd className="mt-1 text-3xl font-bold tabular-nums text-amber-200">−$197M</dd>
                  <div aria-hidden="true" className="mt-2 h-1.5 w-[34.5%] rounded-full bg-amber-200" />
                </div>
              </dl>
              <p className="mt-4 text-xs leading-5 text-slate-300">Rounded net flows. Friday is included in the weekly total. <a href="#sources" className="rounded font-semibold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-cyan-200">Source: Farside Investors</a>.</p>
            </figure>
          </div>
        </header>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-12">
          <nav aria-label="In this brief" className="self-start rounded-2xl border border-white/15 bg-[#0a1525] px-5 py-4 lg:sticky lg:top-28 lg:col-start-2 lg:row-start-1">
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-cyan-200">In this brief</p>
            <ul className="mt-2 grid gap-x-4 sm:grid-cols-2 lg:grid-cols-1">
              {sections.map(([id, label]) => (
                <li key={id}><a href={"#" + id} className="inline-flex min-h-11 items-center rounded text-sm text-slate-200 underline decoration-slate-500 underline-offset-4 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-200">{label}</a></li>
              ))}
            </ul>
          </nav>
          <div className="min-w-0 space-y-9 lg:col-start-1 lg:row-start-1">
            <aside aria-label="The takeaway" className="rounded-2xl border border-cyan-300/25 bg-cyan-300/10 px-5 py-4 sm:px-6">
              <p className="text-xs font-bold uppercase tracking-[0.15em] text-cyan-200">The takeaway</p>
              <p className="mt-2 text-lg font-semibold leading-7 text-white">A bounce is not a recovery.</p>
              <p className="mt-1 text-sm leading-6 text-slate-200">December ETF flows were still negative through Friday. Look for steady demand and enough buyers on dips, not just a higher price.</p>
            </aside>

            <section aria-labelledby="us-warning" className="space-y-3">
              <h2 id="us-warning" className="scroll-mt-28 text-2xl font-bold tracking-tight text-white">What the U.S. warning actually said</h2>
              <p className="leading-7 text-slate-300">On December 2, the NSA urged national-security system operators to upgrade their cryptography. A joint U.S. statement said recent AI advances did not pose an immediate, widespread threat to the cryptography in question. Neither statement was a blanket instruction to sell digital assets, and neither establishes that Bitcoin was breached.</p>
            </section>

            <section aria-labelledby="what-to-watch" className="space-y-4">
              <h2 id="what-to-watch" className="scroll-mt-28 text-2xl font-bold tracking-tight text-white">Three signals to watch</h2>
              <ol className="grid gap-3 sm:grid-cols-3">
                {watch.map(([label, question], index) => (
                  <li key={label} className="rounded-2xl border border-white/15 bg-[#0a1525] p-4">
                    <span aria-hidden="true" className="text-xs font-bold tabular-nums text-cyan-200">0{index + 1}</span>
                    <h3 className="mt-2 font-semibold text-white">{label}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-300">{question}</p>
                  </li>
                ))}
              </ol>
              <p className="text-sm leading-6 text-slate-300">Those signs together tell us more than a single strong day.</p>
            </section>

            <section aria-labelledby="before-risking-more" className="space-y-3">
              <h2 id="before-risking-more" className="scroll-mt-28 text-2xl font-bold tracking-tight text-white">Before risking more</h2>
              <p className="leading-7 text-slate-300">Keep money you will need soon separate from volatile assets. Increasing leverage to recover a loss raises the risk of another loss. Before moving funds to an exchange or custodian, check who controls them and how withdrawals work.</p>
              <div className="mt-4 rounded-2xl border border-cyan-300/25 bg-[#0c2131] p-5 sm:p-6">
                <h3 className="text-lg font-semibold text-white">See what a late entry can cost</h3>
                <p className="mt-2 text-sm leading-6 text-slate-200">Explore how fees and timing affect a simulated trade. The examples do not represent live performance.</p>
                <Link href="/trade-lens" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-cyan-200 px-4 py-2 text-sm font-bold text-[#071324] hover:bg-cyan-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-200">Try GEM Trade Lens <span aria-hidden="true">→</span></Link>
              </div>
            </section>

            <footer aria-labelledby="sources" className="border-t border-white/15 pt-6">
              <h2 id="sources" className="scroll-mt-28 text-xl font-bold text-white">Sources</h2>
              <ul className="mt-3 divide-y divide-white/10">
                {sources.map(([name, label, href]) => (
                  <li key={href}><a href={href} className="block rounded py-3 focus-visible:outline-2 focus-visible:outline-cyan-200">
                    <span className="block text-sm font-semibold text-cyan-200 underline underline-offset-4">{name}</span>
                    <span className="mt-1 block text-xs leading-5 text-slate-300">{label}</span>
                  </a></li>
                ))}
              </ul>
              <p className="mt-4 text-xs leading-5 text-slate-300">Market information only. Not investment advice.</p>
            </footer>
          </div>
        </div>
      </article>
    </div>
  );
}
