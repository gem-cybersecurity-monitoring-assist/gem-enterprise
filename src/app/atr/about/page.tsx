import Link from "next/link";
import { ArrowRight, Building2, Eye, FileCheck, Lock, MessageSquare, Shield, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AutoplayVideo } from "@/components/hub/AutoplayVideo";

const focusAreas = [
  { icon: Building2, title: "Property acquisition support", description: "We help clients define what they are looking for, review property focus areas against those criteria, and prepare for viewings and next steps with a clear record of what was discussed." },
  { icon: Eye, title: "Portfolio review", description: "Existing holdings and priorities are reviewed in conversation, so decisions about holding, improving, or repositioning a property start from the client's own objectives." },
  { icon: FileCheck, title: "Closing coordination", description: "From accepted terms through closing, we keep the document checklist, responsibilities, and timeline visible so clients know what happens next and who owns each step." },
];

const pillars = [
  { icon: Users, title: "Client-first relationships", description: "Every engagement starts with the client's goals, constraints, and questions. Recommendations are explained in plain language before any commitment is made." },
  { icon: Shield, title: "Documented process", description: "Criteria, reviews, and decisions are recorded as we go, giving clients a clear trail from first conversation to closing and beyond." },
  { icon: MessageSquare, title: "Clear communication", description: "Clients know who to contact, what information is needed, and when to expect an update at each stage of the work." },
  { icon: Lock, title: "Privacy and discretion", description: "Client information is treated as confidential and shared only where it is needed to progress the work the client has asked for." },
];

const process = [
  { step: "01", title: "Conversation", description: "We discuss your objectives, property interests, and any constraints, and agree how we will work together." },
  { step: "02", title: "Property focus", description: "Together we narrow the focus areas and criteria that fit your objectives, so reviews stay relevant." },
  { step: "03", title: "Review and due diligence", description: "Properties under consideration are reviewed against your criteria, with documents and questions tracked openly." },
  { step: "04", title: "Closing and ongoing contact", description: "We coordinate the closing steps with you and remain available for portfolio reviews and future decisions." },
];

export default function AtrAboutPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <section className="border-b bg-gradient-to-b from-amber-50 to-background dark:from-amber-950/20">
        <div className="container mx-auto max-w-7xl px-6 py-16">
          <Badge variant="outline" className="mb-4 border-amber-300 text-amber-700 dark:text-amber-300">About Alliance Trust Realty</Badge>
          <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">A property relationship built on clarity and care</h1>
          <p className="mt-5 max-w-3xl text-lg text-muted-foreground">Alliance Trust Realty works with clients on property acquisition, portfolio review, and closing coordination. Our approach is straightforward: understand your objectives first, review options against them openly, and keep every step documented.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild className="bg-amber-600 hover:bg-amber-700"><Link href="/atr/properties">Explore property focus areas <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button asChild variant="outline"><Link href="/contact">Talk to our team</Link></Button>
          </div>
        </div>
      </section>
      <section className="container mx-auto max-w-7xl px-6 py-12">
        <AutoplayVideo src="/images/platform/atr-hero.mp4" poster="/images/platform/atr-hero.jpg" label="Alliance Trust Realty property walkthrough, portfolio review and closing" className="aspect-video w-full rounded-2xl object-cover" />
      </section>
      <section className="container mx-auto max-w-7xl px-6 pb-16">
        <h2 className="text-3xl font-bold tracking-tight">What we do</h2>
        <p className="mt-3 max-w-3xl text-muted-foreground">Three connected areas of work, each shaped around the client rather than a fixed package.</p>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {focusAreas.map((area) => (
            <Card key={area.title}><CardContent className="p-6"><area.icon className="h-8 w-8 text-amber-600" /><h3 className="mt-4 text-xl font-semibold">{area.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{area.description}</p></CardContent></Card>
          ))}
        </div>
      </section>
      <section className="border-y bg-muted/30">
        <div className="container mx-auto max-w-7xl px-6 py-16">
          <h2 className="text-3xl font-bold tracking-tight">How client relationships work</h2>
          <p className="mt-3 max-w-3xl text-muted-foreground">The pillars below guide every engagement, from the first conversation through closing and ongoing reviews.</p>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {pillars.map((pillar) => (
              <Card key={pillar.title}><CardContent className="p-6"><pillar.icon className="h-7 w-7 text-amber-600" /><h3 className="mt-4 font-semibold">{pillar.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{pillar.description}</p></CardContent></Card>
            ))}
          </div>
        </div>
      </section>
      <section className="container mx-auto max-w-7xl px-6 py-16">
        <h2 className="text-3xl font-bold tracking-tight">Our process</h2>
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {process.map((item) => (
            <div key={item.step} className="rounded-2xl border p-6"><p className="text-sm font-semibold text-amber-600">{item.step}</p><h3 className="mt-2 font-semibold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{item.description}</p></div>
          ))}
        </div>
        <div className="mt-12 rounded-2xl border bg-amber-50 p-8 dark:bg-amber-950/20">
          <h2 className="text-2xl font-bold">Start with a conversation</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">Tell us what you are trying to achieve with property, and we will explain how we would approach it and what the next steps would be.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild className="bg-amber-600 hover:bg-amber-700"><Link href="/atr/invest">How investing with ATR works</Link></Button>
            <Button asChild variant="outline"><Link href="/contact">Contact us</Link></Button>
          </div>
        </div>
      </section>
    </div>
  );
}
