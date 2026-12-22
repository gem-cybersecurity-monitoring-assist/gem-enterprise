import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Globe,
  MessageSquare,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AutoplayVideo } from "@/components/hub/AutoplayVideo";

export const metadata: Metadata = {
  title: { absolute: "GEM Community" },
  description:
    "Strategic Circles, executive briefings, knowledge library, secure messaging and member opportunities inside GEM Enterprise. Membership is by request and review.",
};

const sections = [
  {
    icon: Users,
    title: "Member Circles",
    href: "/community-hub/circles",
    desc: "Topic-focused working groups for senior principals coordinating across domains and jurisdictions, each with a defined focus and working cadence.",
    img: "/images/community/circles.jpg",
    imgAlt: "Members in a Strategic Circle discussion around dashboards",
  },
  {
    icon: Calendar,
    title: "Events",
    href: "/community-hub/events",
    desc: "Private briefings, in-person summits and closed working sessions. Registration is reviewed by the Chair or host.",
    img: "/images/community/events.jpg",
    imgAlt: "An executive briefing session in progress",
  },
  {
    icon: BookOpen,
    title: "Knowledge Library",
    href: "/community-hub/knowledge",
    desc: "Intelligence briefs, playbooks and regulatory analysis authored for working principals.",
    img: "/images/community/knowledge.jpg",
    imgAlt: "Analysts reviewing intelligence briefs and dashboards",
  },
  {
    icon: MessageSquare,
    title: "Messaging",
    href: "/community-hub/messages",
    desc: "Secure member conversations and document sharing inside the member workspace.",
    img: "/images/community/messaging.jpg",
    imgAlt: "Professionals sharing documents in secure conversation",
  },
  {
    icon: Globe,
    title: "Opportunities",
    href: "/community-hub/opportunities",
    desc: "Member introductions across capital, mandates and partnerships, coordinated through GEM review.",
    img: "/images/community/opportunity.jpg",
    imgAlt: "An introduction handshake between professionals",
  },
];

export default function CommunityHubPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <section className="relative overflow-hidden pb-0 pt-32">
        <div className="relative h-[500px]">
          <AutoplayVideo
            src="/images/community/hero.mp4"
            poster="/images/community/hero.jpg"
            label="Members connecting and reviewing dashboards in the GEM Community hub"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-background/20" />
          <div className="absolute inset-0 flex items-end pb-16">
            <div className="container mx-auto max-w-7xl px-6">
              <h1 className="mb-4 text-5xl font-black text-white md:text-7xl">
                GEM Community
              </h1>
              <p className="max-w-2xl text-xl text-slate-300">
                A private community for serious principals: Strategic Circles, executive
                briefings, a knowledge library, secure messaging and member opportunities —
                coordinated with the same controls as the GEM Enterprise platform.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="container mx-auto max-w-7xl px-6 py-24">
        <aside aria-label="GEM Navigator" className="mb-8 flex flex-col gap-4 rounded-2xl border border-cyan-300/25 bg-cyan-300/5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground">GEM Navigator</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">Follow public updates on digital assets, markets and cybersecurity. No membership required.</p>
          </div>
          <Link href="/intel/news/navigator" className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-lg bg-cyan-200 px-4 py-2 text-sm font-bold text-[#071324] hover:bg-cyan-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-200 sm:self-auto">
            Open the daily tracker <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </aside>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {sections.map((section) => {
            const Icon = section.icon;
            return (
              <Link
                key={section.title}
                href={section.href}
                className="group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02] transition-all hover:-translate-y-1 hover:border-cyan-500/30"
              >
                <div className="relative h-48">
                  <Image
                    src={section.img}
                    alt={section.imgAlt}
                    fill
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
                  <div className="absolute left-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/15">
                    <Icon className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                  </div>
                </div>
                <div className="p-6">
                  <h2 className="mb-2 text-lg font-bold text-white transition-colors group-hover:text-cyan-400">
                    {section.title}
                  </h2>
                  <p className="mb-4 text-sm leading-relaxed text-slate-400">{section.desc}</p>
                  <div className="flex items-center gap-1 text-sm font-semibold text-cyan-400 transition-all group-hover:gap-2">
                    Explore <ArrowRight className="h-4 w-4" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="border-t border-white/10 bg-white/[0.02] py-24">
        <div className="container mx-auto grid max-w-7xl items-center gap-16 px-6 lg:grid-cols-2">
          <div>
            <h2 className="mb-6 text-4xl font-black text-white">
              Membership by request and review
            </h2>
            <p className="mb-5 leading-relaxed text-slate-400">
              Community membership is extended to members in good standing whose profile and
              activity fit the group. Request access to begin the review; access is managed
              separately from GEM Enterprise sign-in.
            </p>
            <p className="mb-8 leading-relaxed text-slate-400">
              Eligibility, moderation and security controls apply to every community feature,
              and specialist AI access is assigned separately.
            </p>
            <div className="flex flex-wrap gap-4">
              <Button asChild className="rounded-full bg-cyan-400 px-6 font-semibold text-black hover:bg-cyan-500">
                <Link href="/request-access">Request access</Link>
              </Button>
              <Button asChild variant="outline" className="rounded-full border-white/20 px-6 font-semibold text-white hover:bg-white/10">
                <Link href="/trust-center">Review Trust Center</Link>
              </Button>
            </div>
          </div>
          <div className="relative h-[360px] overflow-hidden rounded-2xl">
            <Image
              src="/images/community/collaboration.jpg"
              alt="Team performance-review session around a dashboard wall"
              fill
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-background/70 to-transparent" />
          </div>
        </div>
      </section>
    </div>
  );
}
