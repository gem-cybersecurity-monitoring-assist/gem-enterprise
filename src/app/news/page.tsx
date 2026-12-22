import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, Mail, Newspaper, Radar, Shield } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "News and Insights | GEM Cybersecurity",
  description: "Cybersecurity news, threat landscape updates, and insights from GEM, with routes to intelligence news, the newsletter, and resources.",
};

const topics = [
  { icon: Radar, title: "Threat landscape", description: "Developments in cyber threats, attacker tactics, and the vulnerabilities organisations should be aware of." },
  { icon: Shield, title: "Security practice", description: "Practical guidance on protecting systems, people, and data, drawn from the work our teams do with clients." },
  { icon: Newspaper, title: "Service updates", description: "Announcements about GEM services, platform changes, and new ways clients can work with us." },
  { icon: BookOpen, title: "Insights and resources", description: "Longer-form analysis, guides, and reference material for security and business leaders." },
];

const publishing = [
  { step: "01", title: "Reviewed before publication", description: "Updates are checked for accuracy and relevance before they are published, and sources are linked where a story relies on external reporting." },
  { step: "02", title: "Dated and attributable", description: "Published items carry their publication date, so readers can judge how current the information is." },
  { step: "03", title: "Corrected openly", description: "If something we publish turns out to be wrong or out of date, we update it and make the change clear." },
];

const routes = [
  { href: "/intel/news", title: "Intelligence news", description: "The latest intelligence headlines and analysis from our threat intelligence work." },
  { href: "/newsletter", title: "Newsletter", description: "Subscribe to receive updates and insights by email." },
  { href: "/resources", title: "Resources", description: "Guides, reference material, and deeper reading on cybersecurity topics." },
  { href: "/intel", title: "Threat intelligence", description: "How our intelligence briefings work and the focus areas they cover." },
];

export default function NewsPage() {
  return (
    <div className="min-h-screen bg-background">
      <section className="border-b bg-gradient-to-b from-blue-50 to-background dark:from-blue-950/20">
        <div className="container mx-auto max-w-7xl px-6 py-16">
          <Badge variant="outline" className="mb-4 border-blue-300 text-blue-700 dark:text-blue-300">News and Insights</Badge>
          <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">News, updates, and insights from GEM</h1>
          <p className="mt-5 max-w-3xl text-lg text-muted-foreground">This hub explains what we publish and where to find it, from intelligence headlines to longer-form resources and our email newsletter.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild><Link href="/intel/news">Read intelligence news <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button asChild variant="outline"><Link href="/newsletter"><Mail className="mr-2 h-4 w-4" /> Subscribe to the newsletter</Link></Button>
          </div>
        </div>
      </section>
      <section className="container mx-auto max-w-7xl px-6 py-16">
        <h2 className="text-3xl font-bold tracking-tight">Topics we cover</h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {topics.map((topic) => (
            <Card key={topic.title}><CardContent className="p-6"><topic.icon className="h-8 w-8 text-blue-600" /><h3 className="mt-4 text-xl font-semibold">{topic.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{topic.description}</p></CardContent></Card>
          ))}
        </div>
      </section>
      <section className="border-y bg-muted/30">
        <div className="container mx-auto max-w-7xl px-6 py-16">
          <h2 className="text-3xl font-bold tracking-tight">How updates are published</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {publishing.map((item) => (
              <div key={item.step} className="rounded-2xl border bg-background p-6"><p className="text-sm font-semibold text-blue-600">{item.step}</p><h3 className="mt-2 font-semibold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{item.description}</p></div>
            ))}
          </div>
        </div>
      </section>
      <section className="container mx-auto max-w-7xl px-6 py-16">
        <h2 className="text-3xl font-bold tracking-tight">Where to read more</h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {routes.map((route) => (
            <Link key={route.href} href={route.href} className="rounded-2xl border p-6 transition hover:bg-muted/40"><h3 className="font-semibold">{route.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{route.description}</p><span className="mt-4 inline-flex items-center text-sm font-medium text-primary">Open <ArrowRight className="ml-1 h-4 w-4" /></span></Link>
          ))}
        </div>
      </section>
    </div>
  );
}
