import Link from "next/link";
import { ArrowRight, Bell, BookOpen, KeyRound, Radar, Server, ShieldCheck, Webhook } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const coverage = [
  { icon: Radar, title: "Threat intelligence", description: "Programmatic access to intelligence relevant to your organisation, so findings can flow into the tools your team already uses." },
  { icon: Server, title: "Assets and exposure", description: "Asset and exposure information structured for integration with inventory, ticketing, and reporting workflows." },
  { icon: ShieldCheck, title: "Compliance checks", description: "Compliance-related checks and results presented in a form that supports review, evidence gathering, and follow-up." },
  { icon: Bell, title: "Alerts and incidents", description: "Alert and incident information for teams that want security events reflected in their own monitoring and response processes." },
  { icon: Webhook, title: "Webhooks", description: "Event notifications delivered to your systems, so downstream tools can react without constant polling." },
  { icon: KeyRound, title: "Access control", description: "Credentials are issued per organisation after review, with access scoped to the services and data agreed with you." },
];

const accessSteps = [
  { step: "01", title: "Tell us about your use case", description: "Contact us with the systems you want to connect, the data you need, and how your team plans to use it." },
  { step: "02", title: "Review and scoping", description: "We review the request with you, agree scope and access, and confirm any security or data-handling requirements." },
  { step: "03", title: "Credentials and onboarding", description: "Approved organisations receive credentials and onboarding guidance for their agreed integration." },
  { step: "04", title: "Build with support", description: "Use the documentation and API explorer to build, and contact us when you need help or want to extend access." },
];

const docRoutes = [
  { href: "/docs", title: "Documentation", description: "Guides and reference material for integrating with GEM services." },
  { href: "/docs/quickstart", title: "Quickstart", description: "The fastest route from approved access to a working integration." },
  { href: "/api-explorer", title: "API explorer", description: "Explore available API surfaces and how they are structured." },
  { href: "/developers/webhooks", title: "Webhooks", description: "How event notifications are delivered and verified." },
  { href: "/developers/security", title: "Security", description: "How API access, credentials, and data are protected." },
];

export default function DevelopersPage() {
  return (
    <div className="min-h-screen bg-background">
      <section className="border-b bg-gradient-to-b from-slate-50 to-background dark:from-slate-900/40">
        <div className="container mx-auto max-w-7xl px-6 py-16">
          <Badge variant="outline" className="mb-4">Developers</Badge>
          <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">Build on GEM with the API</h1>
          <p className="mt-5 max-w-3xl text-lg text-muted-foreground">The GEM API lets approved organisations bring threat intelligence, asset and exposure information, compliance checks, and alerts into their own tools and workflows. Access is provided by request and review, so integrations start with a clear scope and the right credentials.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild><Link href="/docs/quickstart">Read the quickstart <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button asChild variant="outline"><Link href="/contact">Request API access</Link></Button>
          </div>
        </div>
      </section>
      <section className="container mx-auto max-w-7xl px-6 py-16">
        <h2 className="text-3xl font-bold tracking-tight">What the API covers</h2>
        <p className="mt-3 max-w-3xl text-muted-foreground">Coverage is agreed per organisation during review, based on the services you use and the integration you are building.</p>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {coverage.map((area) => (
            <Card key={area.title}><CardContent className="p-6"><area.icon className="h-8 w-8 text-primary" /><h3 className="mt-4 text-xl font-semibold">{area.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{area.description}</p></CardContent></Card>
          ))}
        </div>
      </section>
      <section className="border-y bg-muted/30">
        <div className="container mx-auto max-w-7xl px-6 py-16">
          <h2 className="text-3xl font-bold tracking-tight">Access by request and review</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {accessSteps.map((item) => (
              <div key={item.step} className="rounded-2xl border bg-background p-6"><p className="text-sm font-semibold text-primary">{item.step}</p><h3 className="mt-2 font-semibold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{item.description}</p></div>
            ))}
          </div>
        </div>
      </section>
      <section className="container mx-auto max-w-7xl px-6 py-16">
        <h2 className="flex items-center gap-3 text-3xl font-bold tracking-tight"><BookOpen className="h-8 w-8 text-primary" /> Documentation</h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {docRoutes.map((route) => (
            <Link key={route.href} href={route.href} className="rounded-2xl border p-6 transition hover:bg-muted/40"><h3 className="font-semibold">{route.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{route.description}</p><span className="mt-4 inline-flex items-center text-sm font-medium text-primary">Open <ArrowRight className="ml-1 h-4 w-4" /></span></Link>
          ))}
        </div>
        <div className="mt-12 rounded-2xl border bg-muted/30 p-8">
          <h2 className="text-2xl font-bold">Talk to us about your integration</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">Email <a className="font-medium text-primary underline" href="mailto:developers@gemcybersecurityassist.com">developers@gemcybersecurityassist.com</a> or use the contact form, and tell us what you want to build.</p>
          <div className="mt-6"><Button asChild><Link href="/contact">Contact us</Link></Button></div>
        </div>
      </section>
    </div>
  );
}
