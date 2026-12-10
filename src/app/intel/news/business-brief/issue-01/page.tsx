import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  BRIEF_PATH, BRIEF_PREHEADER, BRIEF_STORIES, briefStoryAnchor,
} from "@/lib/newsletter/businessBrief";

export const metadata: Metadata = {
  title: "GEM Business Brief | Issue 01",
  description: BRIEF_PREHEADER,
  alternates: { canonical: BRIEF_PATH },
};

const furtherReading: Partial<Record<(typeof BRIEF_STORIES)[number]["slug"], { title: string; url: string }>> = {
  payment: { title: "FBI guidance on business email compromise", url: "https://www.fbi.gov/how-we-can-help-you/common-frauds-and-scams/business-email-compromise" },
  property: { title: "FTC guidance on rental listing scams", url: "https://consumer.ftc.gov/articles/rental-listing-scams" },
};

export default function GemBusinessBriefIssue() {
  return (
    <main className="min-h-screen bg-[#f1f4f0] px-4 py-5 text-[#15292d] sm:px-8 sm:py-10">
      <div className="mx-auto max-w-5xl border-t-4 border-[#15292d] bg-[#fcfcf8] px-5 py-5 sm:px-10">
        <header id="issue" className="scroll-mt-24 border-b border-[#d5dfda] pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-bold uppercase tracking-[0.14em] text-[#14594e]">
            <nav aria-label="Intelligence navigation" className="flex flex-wrap gap-4">
              <Link href="/intel" className="underline underline-offset-4">GEM Intelligence</Link>
              <Link href="/intel/news" className="underline underline-offset-4">GEM News</Link>
            </nav>
            <span>Issue 01</span>
          </div>
          <div className="mt-6 flex items-center gap-3">
            <Image src="/apple-touch-icon.png" alt="GEM" width={44} height={44} className="rounded" />
            <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-5xl">GEM Business Brief</h1>
          </div>
          <p className="mt-4 max-w-xl text-sm leading-6 text-[#3c5457] sm:text-base">
            Practical checks to protect your business and the money it handles.
          </p>
        </header>
        <nav aria-label="In this issue" className="mt-5 grid gap-5 sm:grid-cols-3">
          {BRIEF_STORIES.map((story) => (
            <a key={story.slug} href={`#${briefStoryAnchor(story.slug)}`}
              className="group block rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14594e]">
              <Image src={story.image} alt={story.alt} width={880} height={495} unoptimized
                className="aspect-video w-full rounded-sm object-cover" />
              <span className="mt-3 block text-xs font-bold uppercase tracking-wider text-[#14594e]">{story.category}</span>
              <span className="mt-1 block font-serif text-xl font-bold leading-tight group-hover:underline">{story.title}</span>
            </a>
          ))}
        </nav>
        <section aria-label="Full stories" className="mt-8 space-y-5 border-t-2 border-[#15292d] pt-6">
          {BRIEF_STORIES.map((story) => {
            const reference = furtherReading[story.slug];
            return <article key={story.slug} id={briefStoryAnchor(story.slug)} tabIndex={-1}
              className="scroll-mt-28 border border-[#d5dfda] bg-white p-5 target:border-[#14594e] sm:p-8">
              <p className="text-xs font-bold uppercase tracking-wider text-[#14594e]">{story.category}</p>
              <h2 className="mt-2 font-serif text-2xl font-bold leading-tight sm:text-4xl">{story.title}</h2>
              <p className="mt-3 leading-7 text-[#3c5457]">{story.summary}</p>
              <ol className="mt-4 list-decimal space-y-2 pl-5 leading-7">
                {story.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
              {reference && <p className="mt-4 text-sm"><a href={reference.url} className="underline underline-offset-4">{reference.title}</a></p>}
              <p className="mt-5 text-xs text-[#3c5457]">Photo: <a href={story.source} className="underline">{story.credit} / Pexels</a></p>
            </article>;
          })}
        </section>
        <aside className="mt-6 bg-[#15292d] p-5 text-white sm:p-7">
          <h2 className="font-serif text-xl font-bold">Put these checks to work</h2>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#a9e9d9]">
            <Link href="/business-review" className="underline underline-offset-4">See what the business review covers</Link>
            <Link href="/newsletter" className="underline underline-offset-4">Opt in to GEM Security Intelligence Updates</Link>
          </div>
        </aside>
        <p className="mt-5 text-xs text-[#3c5457]">General guidance, not a verification of any specific account, property, or transaction.</p>
      </div>
    </main>
  );
}
