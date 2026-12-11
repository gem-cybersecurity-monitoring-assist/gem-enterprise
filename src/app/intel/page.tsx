import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Eye, FileText, Radar, Shield, TriangleAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AutoplayVideo } from "@/components/hub/AutoplayVideo";

export const metadata: Metadata = {
  title: "Threat Intelligence",
  description: "GEM Enterprise threat-intelligence briefings covering cyber threats, exposure, and risk for client organisations.",
};

const focusAreas = [
  { icon: Shield, title: "Cyber threat landscape", description: "Briefings cover the tactics, techniques, and threat actors relevant to your sector and technology footprint, explained in terms of what they mean for your organisation." },
  { icon: Eye, title: "Exposure awareness", description: "We review where your organisation is visible or reachable from the outside, and discuss which exposures deserve attention first and why." },
  { icon: TriangleAlert, title: "Risk and impact", description: "Threats are assessed against your assets, services, and obligations, so priorities reflect potential impact rather than headline severity alone." },
  { icon: Radar, title: "Emerging developments", description: "New vulnerabilities, campaigns, and sector developments are tracked and raised with clients when they are relevant to their environment." },
];

const process = [
  { step: "01", title: "Scope", description: "We agree the sectors, technologies, and questions your briefings should cover, and who should receive them." },
  { step: "02", title: "Review", description: "Relevant developments are reviewed against your environment and priorities, separating signal from background noise." },
  { step: "03", title: "Briefing", description: "Findings are presented in plain language with clear recommended actions, owners, and timeframes for discussion." },
  { step: "04", title: "Follow-up", description: "Agreed actions are tracked, questions answered, and the scope adjusted as your environment or priorities change." },
];

export default function IntelPage() {
  return (
    <div className="min-h-screen bg-background">
      <section className="border-b bg-gradient-to-b from-blue-50 to-background dark:from-blue-950/20">
        <div className="container mx-auto max-w-7xl px-6 py-16">
          <Badge variant="outline" className="mb-4 border-blue-300 text-blue-700 dark:text-blue-300">Threat Intelligence</Badge>
          <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">Intelligence briefings shaped around your organisation</h1>
          <p className="mt-5 max-w-3xl text-lg text-muted-foreground">Our intelligence work helps clients understand the cyber threats, exposures, and risks that matter to them, and decide what to do next with confidence.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild><Link href="/intel/news">Read intelligence news <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button asChild variant="outline"><Link href="/contact">Discuss a briefing</Link></Button>
          </div>
        </div>
      </section>
      <section className="container mx-auto max-w-7xl px-6 py-12">
        <AutoplayVideo src="/images/platform/cyber-services.mp4" poster="/images/platform/cyber-services.jpg" label="Analysts reviewing cyber threat intelligence and exposure briefings" className="aspect-video w-full rounded-2xl object-cover" />
      </section>
      <section className="container mx-auto max-w-7xl px-6 pb-16">
        <h2 className="text-3xl font-bold tracking-tight">Intelligence focus areas</h2>
        <p className="mt-3 max-w-3xl text-muted-foreground">Briefings are built from the focus areas below, scoped to each client's sector, footprint, and priorities.</p>
        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          {focusAreas.map((area) => (
            <Card key={area.title}><CardContent className="p-6"><area.icon className="h-8 w-8 text-blue-600" /><h3 className="mt-4 text-xl font-semibold">{area.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{area.description}</p></CardContent></Card>
          ))}
        </div>
      </section>
      <section className="border-t bg-muted/30">
        <div className="container mx-auto max-w-7xl px-6 py-16">
          <h2 className="flex items-center gap-3 text-3xl font-bold tracking-tight"><FileText className="h-8 w-8 text-blue-600" /> How briefings work for clients</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {process.map((item) => (
              <div key={item.step} className="rounded-2xl border bg-background p-6"><p className="text-sm font-semibold text-blue-600">{item.step}</p><h3 className="mt-2 font-semibold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{item.description}</p></div>
            ))}
          </div>
          <div className="mt-12 rounded-2xl border bg-blue-50 p-8 dark:bg-blue-950/20">
            <h2 className="text-2xl font-bold">Put intelligence to work</h2>
            <p className="mt-2 max-w-2xl text-muted-foreground">Tell us about your organisation and the questions you need answered, and we will explain how a briefing engagement would run.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild><Link href="/contact">Contact us</Link></Button>
              <Button asChild variant="outline"><Link href="/resources">Browse resources</Link></Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
