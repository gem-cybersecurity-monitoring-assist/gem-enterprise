"use client";

import Link from "next/link";
import {
  Building2,
  Home,
  Factory,
  Store,
  Search,
  Calendar,
  FileText,
  Key,
  ArrowRight,
  CheckCircle,
  Users,
  ChevronRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AutoplayVideo } from "@/components/hub/AutoplayVideo";

const focusAreas = [
  {
    icon: Home,
    title: "Residential Homes",
    description:
      "Walk through homes with an agent who helps you weigh space, condition and neighborhood fit against how you actually live.",
    considerations: ["Space and layout for your needs", "Condition and likely upkeep", "Neighborhood and daily routines"],
  },
  {
    icon: Building2,
    title: "Commercial Property",
    description:
      "Review offices and commercial units together, talking through location, lease terms and how the space supports your plans.",
    considerations: ["Location and customer access", "Lease or ownership terms", "Fit-out and running costs"],
  },
  {
    icon: Factory,
    title: "Industrial and Logistics",
    description:
      "Consider warehouses and industrial units with support to check access, specification and operational requirements.",
    considerations: ["Access for deliveries and staff", "Specification and services", "Operational requirements"],
  },
  {
    icon: Store,
    title: "Mixed-Use Property",
    description:
      "Explore buildings that combine living and commercial space, and review how each part would be used and managed.",
    considerations: ["How each space will be used", "Management responsibilities", "Planning and permitted use"],
  },
];

const steps = [
  {
    icon: Search,
    title: "Explore and shortlist",
    description: "Tell your agent what you need, then review suitable property types and options together before arranging viewings.",
  },
  {
    icon: Calendar,
    title: "View together",
    description: "Walk through properties with your agent, ask questions on the spot, and compare what you see against your priorities.",
  },
  {
    icon: FileText,
    title: "Review and offer",
    description: "Go through the details and terms together, then prepare an offer that reflects what you have learned.",
  },
  {
    icon: Key,
    title: "Complete and move in",
    description: "Work through the legal and closing steps with guidance, so you know what happens next at each stage.",
  },
];

export default function ATRBuyPage() {
  return (
    <div className="min-h-screen bg-[#0a1628] text-white">
      <section className="bg-gradient-to-b from-[#0f2040] to-[#0a1628] py-20">
        <div className="mx-auto max-w-7xl px-6 text-center">
          <Badge className="mb-6 border-amber-400/30 bg-amber-400/10 text-amber-300">
            <Users className="mr-2 h-4 w-4" /> Agent-guided buying support
          </Badge>
          <h1 className="mx-auto max-w-4xl text-4xl font-bold leading-tight md:text-6xl">
            Buy Property <span className="text-amber-400">with an Agent Beside You</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-300">
            Explore property types with an agent, compare what fits your goals, and
            prepare for viewings and offers with support at each step, from the first
            walk-through to the final signature.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Button asChild size="lg" className="bg-amber-500 text-slate-950 hover:bg-amber-400">
              <Link href="/atr/schedule">
                <Calendar className="mr-2 h-4 w-4" /> Schedule a Viewing
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10">
              <Link href="/atr/contact">
                Talk to an Agent <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="pb-16">
        <div className="mx-auto max-w-7xl px-6">
          <AutoplayVideo
            src="/images/platform/atr-buy.mp4"
            poster="/images/platform/atr-buy.jpg"
            label="Agent guiding buyers through a home and reviewing the offer together"
            className="aspect-video w-full rounded-2xl object-cover"
          />
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-12 text-center">
            <h2 className="text-3xl font-bold md:text-4xl">Property Focus Areas</h2>
            <p className="mx-auto mt-4 max-w-2xl text-slate-300">
              Start from the type of property you are looking for, then review specific
              options with your agent.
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
            <h2 className="text-3xl font-bold md:text-4xl">How Buying Works</h2>
            <p className="mx-auto mt-4 max-w-2xl text-slate-300">
              A guided process, from the first conversation to getting the keys.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {steps.map((step) => (
              <Card key={step.title} className="border-white/10 bg-white/5 text-white">
                <CardHeader>
                  <step.icon className="mb-3 h-8 w-8 text-amber-400" />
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

      <section className="py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="rounded-3xl bg-gradient-to-r from-amber-500 to-amber-400 px-8 py-12 text-center text-slate-950">
            <h2 className="text-3xl font-bold">Ready to Start Looking?</h2>
            <p className="mx-auto mt-4 max-w-2xl">
              Tell us what you are hoping to find, and we will plan the viewings and
              next steps together.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              <Button asChild size="lg" className="bg-slate-950 text-white hover:bg-slate-800">
                <Link href="/atr/schedule">
                  <Calendar className="mr-2 h-4 w-4" /> Schedule a Viewing
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-slate-950/30 bg-transparent text-slate-950 hover:bg-white/20">
                <Link href="/atr/contact">
                  Talk to an Agent <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
