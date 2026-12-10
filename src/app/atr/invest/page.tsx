"use client";

import Link from "next/link";
import {
  TrendingUp,
  Building2,
  Layers,
  BarChart3,
  Shield,
  CheckCircle,
  ArrowRight,
  Calendar,
  Users,
  FileText,
  ChevronRight,
  Globe,
  Home,
  Factory,
  Store,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AutoplayVideo } from "@/components/hub/AutoplayVideo";

const focusAreas = [
  {
    icon: Building2,
    title: "Commercial Property",
    description:
      "Review offices, retail units and other commercial property with an advisor, and talk through tenants, leases and management before you decide.",
    considerations: ["Lease terms and tenant quality", "Management responsibilities", "Location and local demand"],
  },
  {
    icon: Home,
    title: "Residential Property",
    description:
      "Explore homes and apartment buildings as a long-term holding, with a clear conversation about upkeep, letting and your timeline.",
    considerations: ["Condition and maintenance", "Letting and management options", "Your holding timeline"],
  },
  {
    icon: Factory,
    title: "Industrial and Logistics",
    description:
      "Consider warehouses and industrial units, and review access, specification and occupier needs together before committing.",
    considerations: ["Access and specification", "Occupier requirements", "Lease structure"],
  },
  {
    icon: Store,
    title: "Mixed-Use and Development",
    description:
      "Look at mixed-use buildings and development opportunities with support to weigh planning, costs and risk at each stage.",
    considerations: ["Planning position", "Costs and contingencies", "Delivery risk"],
  },
];

const steps = [
  {
    title: "Start the conversation",
    description: "Talk through your goals, timeline and comfort with risk so any property review starts from what matters to you.",
  },
  {
    title: "Review the options",
    description: "Compare property types and individual opportunities together, including costs, management and exit considerations.",
  },
  {
    title: "Decide with clear terms",
    description: "Review the documents and terms in plain language before you commit, and ask questions until the decision feels informed.",
  },
  {
    title: "Monitor and adjust",
    description: "Keep reviewing progress with your advisor and revisit the plan as your goals or circumstances change.",
  },
];

const features = [
  {
    icon: Layers,
    title: "Diversification, discussed",
    description: "Spread exposure across property types and strategies rather than relying on a single asset, and review the balance together.",
  },
  {
    icon: BarChart3,
    title: "Clear reporting",
    description: "Follow portfolio updates and discuss income, costs and next steps in plain language, without jargon.",
  },
  {
    icon: Shield,
    title: "Risk, discussed openly",
    description: "Property values and income can go down as well as up. Risks are talked through before decisions, not buried in small print.",
  },
  {
    icon: Globe,
    title: "Local knowledge",
    description: "Review locations and local demand with people who can explain the context behind a property, not just its headline.",
  },
  {
    icon: FileText,
    title: "Documents explained",
    description: "Leases, contracts and reports are walked through with you so you understand what you are agreeing to.",
  },
  {
    icon: Users,
    title: "A person to talk to",
    description: "Questions about your portfolio go to an advisor who knows your goals, not just a dashboard.",
  },
];

export default function ATRInvestPage() {
  return (
    <div className="min-h-screen bg-[#0a1628] text-white">
      <section className="bg-gradient-to-b from-[#0f2040] to-[#0a1628] py-20">
        <div className="mx-auto max-w-7xl px-6 text-center">
          <Badge className="mb-6 border-amber-400/30 bg-amber-400/10 text-amber-300">
            <Users className="mr-2 h-4 w-4" /> Advisor-led investment conversations
          </Badge>
          <h1 className="mx-auto max-w-4xl text-4xl font-bold leading-tight md:text-6xl">
            Invest in Real Estate <span className="text-amber-400">with an Advisor Beside You</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-300">
            Review property opportunities with a person who knows your goals. Talk through
            income, costs, management and risk before you decide, and keep reviewing the
            plan together as things change.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Button asChild size="lg" className="bg-amber-500 text-slate-950 hover:bg-amber-400">
              <Link href="/atr/contact">
                Talk to an Advisor <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10">
              <Link href="/atr/schedule">
                <Calendar className="mr-2 h-4 w-4" /> Schedule a Conversation
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="pb-16">
        <div className="mx-auto max-w-7xl px-6">
          <AutoplayVideo
            src="/images/platform/atr-invest.mp4"
            poster="/images/platform/atr-invest.jpg"
            label="Advisor reviewing an investment portfolio with clients"
            className="aspect-video w-full rounded-2xl object-cover"
          />
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-12 text-center">
            <h2 className="text-3xl font-bold md:text-4xl">Property Focus Areas</h2>
            <p className="mx-auto mt-4 max-w-2xl text-slate-300">
              Start from the type of property that fits your goals, then review specific
              opportunities with your advisor.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            {focusAreas.map((area) => (
              <Card key={area.title} className="border-white/10 bg-white/5 text-white">
                <CardHeader>
                  <area.icon className="mb-3 h-8 w-8 text-amber-400" />
                  <CardTitle>{area.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-slate-300">{area.description}</p>
                  <ul className="mt-5 space-y-2">
                    {area.considerations.map((item) => (
                      <li key={item} className="flex items-center gap-2 text-sm text-slate-200">
                        <CheckCircle className="h-4 w-4 shrink-0 text-amber-400" /> {item}
                      </li>
                    ))}
                  </ul>
                  <Button asChild variant="outline" className="mt-6 border-white/20 bg-transparent text-white hover:bg-white/10">
                    <Link href="/atr/contact">
                      Discuss This Focus <ChevronRight className="ml-1 h-4 w-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#0f2040]/60 py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-12 text-center">
            <h2 className="text-3xl font-bold md:text-4xl">How It Works</h2>
            <p className="mx-auto mt-4 max-w-2xl text-slate-300">
              A guided process, from the first conversation to ongoing reviews.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, index) => (
              <Card key={step.title} className="border-white/10 bg-white/5 text-white">
                <CardHeader>
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-amber-500 font-bold text-slate-950">
                    {index + 1}
                  </div>
                  <CardTitle className="text-lg">{step.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-slate-300">{step.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-12 text-center">
            <TrendingUp className="mx-auto mb-4 h-10 w-10 text-amber-400" />
            <h2 className="text-3xl font-bold md:text-4xl">Built Around the Relationship</h2>
            <p className="mx-auto mt-4 max-w-2xl text-slate-300">
              Tools and reporting support the conversation. They do not replace it.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <Card key={feature.title} className="border-white/10 bg-white/5 text-white">
                <CardHeader>
                  <feature.icon className="mb-3 h-8 w-8 text-amber-400" />
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-slate-300">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
          <Card className="mt-10 border-amber-400/30 bg-amber-400/10 text-white">
            <CardContent className="flex gap-4 p-6">
              <Shield className="h-6 w-6 shrink-0 text-amber-300" />
              <p className="text-sm leading-relaxed text-slate-200">
                Investing involves risk, including the possible loss of capital. Property
                values and income can fall as well as rise, and projections are not
                guarantees of future results. Review the risks, costs and terms with your
                advisor before making any decision.
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="pb-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="rounded-3xl bg-gradient-to-r from-amber-500 to-amber-400 px-8 py-12 text-center text-slate-950">
            <h2 className="text-3xl font-bold">Start with a Conversation</h2>
            <p className="mx-auto mt-4 max-w-2xl">
              Tell us what you are hoping to achieve, and we will review the property
              options that could fit, together.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              <Button asChild size="lg" className="bg-slate-950 text-white hover:bg-slate-800">
                <Link href="/atr/contact">
                  Talk to an Advisor <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-slate-950/30 bg-transparent text-slate-950 hover:bg-white/20">
                <Link href="/atr/schedule">
                  <Calendar className="mr-2 h-4 w-4" /> Schedule a Conversation
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
