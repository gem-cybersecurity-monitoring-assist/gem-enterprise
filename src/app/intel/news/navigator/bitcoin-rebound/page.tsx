import type { Metadata } from "next";
import Link from "next/link";

const title = "Bitcoin bounced. What would confirm the recovery?";
const description =
  "A Dec. 13, 2026 market brief on Bitcoin ETF flows, the U.S. encryption warning, and what would signal a more durable rebound.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/intel/news/navigator/bitcoin-rebound" },
};

const sources = [
  ["Farside Investors: U.S. spot Bitcoin ETF flows", "https://farside.co.uk/bitcoin-etf-flow-all-data/"],
  ["NSA: Dec. 2 advisory on post-quantum security", "https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/NSA-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/"],
  ["U.S. joint statement on cryptography and critical infrastructure (PDF)", "https://www.whitehouse.gov/wp-content/uploads/2026/12/Encryption-Statement.pdf"],
] as const;

export default function BitcoinReboundBrief() {
  return (
    <div className="min-h-screen bg-[#020817] text-white">
      <article className="mx-auto max-w-3xl px-6 py-16">
      <Link href="/intel/news" className="underline">Back to GEM News</Link>
      <header className="my-8 border-b pb-7">
        <p className="text-sm font-semibold uppercase tracking-widest">GEM Business Brief | Navigator</p>
        <time dateTime="2026-12-13" className="my-2 block text-sm">December 13, 2026</time>
        <h1 className="text-4xl font-bold leading-tight">{title}</h1>
        <p className="mt-5 text-lg leading-relaxed">
          U.S. spot Bitcoin ETFs took in about $571 million net in the week ended December 11.
          Friday alone saw about $197 million leave, and December was still negative through Friday.
          That is a sign of renewed interest, not proof that the rebound will hold.
        </p>
      </header>
      <section className="space-y-2 py-4" aria-labelledby="us-warning">
        <h2 id="us-warning" className="text-2xl font-semibold">What the U.S. warning actually said</h2>
        <p className="leading-relaxed">
          On December 2, the NSA urged national-security system operators to upgrade their cryptography.
          A joint U.S. statement said recent AI advances did not pose an immediate, widespread threat to
          the cryptography in question. Neither statement was a blanket instruction to sell digital
          assets, and neither establishes that Bitcoin was breached.
        </p>
      </section>
      <section className="space-y-2 py-4" aria-labelledby="what-to-watch">
        <h2 id="what-to-watch" className="text-2xl font-semibold">What we are watching next</h2>
        <ul className="list-disc space-y-2 pl-6">
          <li>Do ETF inflows persist across several sessions?</li>
          <li>When Bitcoin dips, are there still enough buy orders near the market price?</li>
          <li>Does the cost of entering and exiting stay manageable?</li>
        </ul>
        <p>Those signs together tell us more than a single strong day.</p>
      </section>
      <section className="space-y-2 py-4" aria-labelledby="before-risking-more">
        <h2 id="before-risking-more" className="text-2xl font-semibold">Before risking more</h2>
        <p className="leading-relaxed">
          Keep money you will need soon separate from volatile assets. Increasing leverage to recover a
          loss raises the risk of another loss. Before moving funds to an exchange or custodian, check
          who controls them and how withdrawals work.
        </p>
        <p><Link href="/trade-lens" className="font-semibold underline">Try GEM Trade Lens</Link>{" "}
          to see how fees and a late entry change a simulated result. The examples are not live performance.</p>
      </section>
      <footer className="mt-8 border-t pt-5">
        <h2 className="text-xl font-semibold">Sources</h2>
        <ul className="list-disc space-y-2 pl-6">
          {sources.map(([label, url]) => <li key={url}><a href={url} className="underline">{label}</a></li>)}
        </ul>
        <p className="mt-5 text-sm">Market information only. Not investment advice.</p>
      </footer>
      </article>
    </div>
  );
}
