import Link from "next/link";
import { ArrowRight, Building, Building2, Factory, Home, Landmark, Store } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AutoplayVideo } from "@/components/hub/AutoplayVideo";

const focusAreas = [
  { icon: Home, title: "Residential property", description: "Homes and residential holdings reviewed against your living, letting, or longer-term ownership objectives, with condition, location, and running costs discussed openly." },
  { icon: Building2, title: "Commercial property", description: "Office and commercial space considered in the context of occupancy plans, lease structure, and the practical needs of the people who will use it." },
  { icon: Building, title: "Multi-family property", description: "Multi-unit residential property reviewed with attention to management responsibilities, tenant considerations, and maintenance planning." },
  { icon: Store, title: "Retail property", description: "Retail premises assessed around footfall, frontage, neighbouring uses, and the fit with your trading or investment objectives." },
  { icon: Factory, title: "Industrial property", description: "Industrial and logistics space considered for access, layout, servicing, and suitability for the operations you have in mind." },
  { icon: Landmark, title: "Mixed-use property", description: "Properties combining residential, retail, or office elements, reviewed as a whole so each part and its obligations are understood." },
];

const process = [
  { step: "01", title: "Share your criteria", description: "Tell us the property types, locations, and objectives you have in mind, and any constraints we should work within." },
  { step: "02", title: "Review focus areas", description: "We discuss which focus areas fit your criteria and what to look for, so property reviews stay relevant to your goals." },
  { step: "03", title: "Viewings and due diligence", description: "Properties under consideration are viewed and reviewed with documents and questions tracked in one place." },
  { step: "04", title: "Terms and closing", description: "When you decide to proceed, we coordinate terms, responsibilities, and closing steps with you through to completion." },
];

export default function AtrPropertiesPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <section className="border-b bg-gradient-to-b from-amber-50 to-background dark:from-amber-950/20">
        <div className="container mx-auto max-w-7xl px-6 py-16">
          <Badge variant="outline" className="mb-4 border-amber-300 text-amber-700 dark:text-amber-300">Property Focus Areas</Badge>
          <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">Property focus areas, reviewed around your objectives</h1>
          <p className="mt-5 max-w-3xl text-lg text-muted-foreground">Alliance Trust Realty works across the property types below. Rather than browsing listings, clients start with a conversation about objectives and criteria, and we review suitable focus areas together.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild className="bg-amber-600 hover:bg-amber-700"><Link href="/atr/invest">How investing with ATR works <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button asChild variant="outline"><Link href="/contact">Discuss your criteria</Link></Button>
          </div>
        </div>
      </section>
      <section className="container mx-auto max-w-7xl px-6 py-12">
        <AutoplayVideo src="/images/platform/atr-invest.mp4" poster="/images/platform/atr-invest.jpg" label="Advisor reviewing property focus areas with clients" className="aspect-video w-full rounded-2xl object-cover" />
      </section>
      <section className="container mx-auto max-w-7xl px-6 pb-16">
        <h2 className="text-3xl font-bold tracking-tight">Focus areas</h2>
        <p className="mt-3 max-w-3xl text-muted-foreground">Each area is approached the same way: clear criteria, documented review, and honest discussion of responsibilities and next steps.</p>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {focusAreas.map((area) => (
            <Card key={area.title}><CardContent className="p-6"><area.icon className="h-8 w-8 text-amber-600" /><h3 className="mt-4 text-xl font-semibold">{area.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{area.description}</p></CardContent></Card>
          ))}
        </div>
      </section>
      <section className="border-t bg-muted/30">
        <div className="container mx-auto max-w-7xl px-6 py-16">
          <h2 className="text-3xl font-bold tracking-tight">How a property review works</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {process.map((item) => (
              <div key={item.step} className="rounded-2xl border bg-background p-6"><p className="text-sm font-semibold text-amber-600">{item.step}</p><h3 className="mt-2 font-semibold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{item.description}</p></div>
            ))}
          </div>
          <div className="mt-12 rounded-2xl border bg-amber-50 p-8 dark:bg-amber-950/20">
            <h2 className="text-2xl font-bold">Tell us what you are looking for</h2>
            <p className="mt-2 max-w-2xl text-muted-foreground">Share your objectives and criteria, and we will explain which focus areas we would review with you and how the process would run.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild className="bg-amber-600 hover:bg-amber-700"><Link href="/contact">Contact us</Link></Button>
              <Button asChild variant="outline"><Link href="/atr/about">About Alliance Trust Realty</Link></Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
