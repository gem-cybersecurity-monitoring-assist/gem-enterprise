import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { parseCatalogSource } from "@/lib/newsletter/catalog-source";
import { isCatalogNewsletterPageOpen } from "@/lib/newsletter/topic-availability";
import NewsletterSignupForm from "./TopicSignupForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Catalog Preflight | GEM Today",
  description: "Practical catalog import tips for Shopify merchants and migration agencies.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/newsletter/catalog" },
};

export default async function CatalogNewsletterPage({ searchParams }: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  if (!isCatalogNewsletterPageOpen()) notFound();
  const source = parseCatalogSource((await searchParams).from);
  return (
    <main className="min-h-screen bg-[#0d121b] px-5 py-10 text-white sm:py-16">
      <div className="mx-auto max-w-6xl">
        <Link href="/" className="text-sm text-cyan-300">Back to GEM Enterprise</Link>
        <div className="mt-10 grid items-start gap-10 lg:grid-cols-2">
          <section>
            <p className="text-sm font-semibold uppercase tracking-wide text-emerald-300">GEM Today / Catalog Preflight</p>
            <h1 className="mt-3 text-4xl font-bold leading-tight sm:text-5xl">Catch supplier CSV errors before your Shopify import.</h1>
            <p className="mt-5 text-lg leading-8 text-white/70">For Shopify merchants and migration teams. See how three sample rows produced four findings: a missing SKU, two duplicate SKU flags, and an invalid price.</p>
            <video controls playsInline preload="none" poster="/images/newsletter/catalog-preflight-sample.jpg"
              className="mt-6 w-full rounded-xl border border-white/15" aria-label="Catalog Preflight sample walkthrough">
              <source src="/images/newsletter/catalog-preflight-walkthrough.mp4" type="video/mp4" />
            </video>
            <details className="mt-3 text-sm leading-6 text-white/70">
              <summary className="cursor-pointer text-cyan-300">Read the demo summary</summary>
              <p className="mt-2">The demo loads three sample supplier rows into Catalog Preflight. The report flags two rows that share a SKU, a row missing a SKU, and one invalid price. The tool also checks stock quantities. CSVs stay on your device; no Shopify login or store access is required.</p>
            </details>
            <a className="mt-5 inline-block font-semibold text-cyan-300 underline" href="https://gem-catalog-link-live.analyzer-d94.workers.dev/download/">See the $25 desktop tool</a>
            <p className="mt-2 text-sm text-white/65">The newsletter is free. The tool costs $25 USD once, plus applicable tax.</p>
          </section>
          <NewsletterSignupForm topicsEnabled catalogSource={source} />
        </div>
      </div>
    </main>
  );
}
