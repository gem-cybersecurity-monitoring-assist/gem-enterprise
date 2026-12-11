import Link from "next/link";
import { ArrowRight, BarChart3, Building2, FileCheck, Lock, MessageSquare, Shield, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AutoplayVideo } from "@/components/hub/AutoplayVideo";

const pillars = [
  { icon: Building2, title: "Portfolio oversight", description: "A structured view of property holdings, priorities, and upcoming decisions, reviewed with your team rather than presented as a dashboard of figures." },
  { icon: FileCheck, title: "Reporting and documentation", description: "Reviews, criteria, and decisions are documented as they happen, so stakeholders can trace how a conclusion was reached." },
  { icon: Users, title: "Named points of contact", description: "Enterprise clients work with agreed contacts and a clear escalation path, so questions reach the right person without delay." },
  { icon: Lock, title: "Confidential handling", description: "Commercially sensitive information is treated as confidential and shared only with the people who need it to progress agreed work." },
  { icon: Shield, title: "Considered risk review", description: "Property decisions are reviewed against your stated objectives and constraints, with trade-offs discussed openly before commitments are made." },
  { icon: MessageSquare, title: "Regular review cadence", description: "We agree a review rhythm that fits your organisation, covering holdings, pipeline, and actions from previous meetings." },
];

const process = [
  { step: "01", title: "Discovery", description: "We learn about your organisation, property objectives, decision-makers, and any constraints or approval routes." },
  { step: "02", title: "Scope and working agreement", description: "Together we agree the scope of work, reporting expectations, contacts, and how decisions will be recorded." },
  { step: "03", title: "Reviews and recommendations", description: "Property focus areas and holdings are reviewed against your objectives, with recommendations explained in plain language." },
  { step: "04", title: "Ongoing partnership", description: "Regular reviews keep priorities current, and agreed actions are tracked through to closing and beyond." },
];

export default function AtrEnterprisePage() {
  return (
    <div className="min-h-screen bg-background">
      <section className="border-b bg-gradient-to-b from-amber-50 to-background dark:from-amber-950/20">
        <div className="container mx-auto max-w-7xl px-6 py-16">
          <Badge variant="outline" className="mb-4 border-amber-300 text-amber-700 dark:text-amber-300">Enterprise</Badge>
          <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">Property partnership for organisations</h1>
          <p className="mt-5 max-w-3xl text-lg text-muted-foreground">Alliance Trust Realty supports organisations with property acquisition, portfolio review, and closing coordination, structured around documented process, clear contacts, and regular reviews.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild className="bg-amber-600 hover:bg-amber-700"><Link href="/enterprise/contact">Start an enterprise conversation <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button asChild variant="outline"><Link href="/contact">Contact us</Link></Button>
          </div>
        </div>
      </section>
      <section className="container mx-auto max-w-7xl px-6 py-12">
        <AutoplayVideo src="/images/platform/enterprise-solutions.mp4" poster="/images/platform/enterprise-solutions.jpg" label="Enterprise team reviewing property portfolio and reporting workflows" className="aspect-video w-full rounded-2xl object-cover" />
      </section>
      <section className="container mx-auto max-w-7xl px-6 pb-16">
        <h2 className="flex items-center gap-3 text-3xl font-bold tracking-tight"><BarChart3 className="h-8 w-8 text-amber-600" /> How we work with enterprise clients</h2>
        <p className="mt-3 max-w-3xl text-muted-foreground">The pillars below describe the working relationship we aim to build with every organisation, whatever its size or property objectives.</p>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {pillars.map((pillar) => (
            <Card key={pillar.title}><CardContent className="p-6"><pillar.icon className="h-8 w-8 text-amber-600" /><h3 className="mt-4 text-xl font-semibold">{pillar.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{pillar.description}</p></CardContent></Card>
          ))}
        </div>
      </section>
      <section className="border-t bg-muted/30">
        <div className="container mx-auto max-w-7xl px-6 py-16">
          <h2 className="text-3xl font-bold tracking-tight">Our process</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {process.map((item) => (
              <div key={item.step} className="rounded-2xl border bg-background p-6"><p className="text-sm font-semibold text-amber-600">{item.step}</p><h3 className="mt-2 font-semibold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{item.description}</p></div>
            ))}
          </div>
          <div className="mt-12 rounded-2xl border bg-amber-50 p-8 dark:bg-amber-950/20">
            <h2 className="text-2xl font-bold">Discuss your organisation's property objectives</h2>
            <p className="mt-2 max-w-2xl text-muted-foreground">Tell us what your organisation is trying to achieve, and we will explain how we would structure the work and what the first steps would be.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild className="bg-amber-600 hover:bg-amber-700"><Link href="/enterprise/contact">Enterprise contact</Link></Button>
              <Button asChild variant="outline"><Link href="/atr/properties">Property focus areas</Link></Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
