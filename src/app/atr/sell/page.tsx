"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Home,
  DollarSign,
  Users,
  Clock,
  Shield,
  Globe,
  Headphones,
  CheckCircle,
  ArrowRight,
  Sparkles,
  Tag,
  FileCheck,
  Calendar,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AutoplayVideo } from "@/components/hub/AutoplayVideo";

const highlights = [
  { icon: Tag, title: "Pricing Review", description: "Evidence-led discussion" },
  { icon: Sparkles, title: "Presentation", description: "Prepare to show well" },
  { icon: Users, title: "Buyer Enquiries", description: "Managed conversations" },
  { icon: FileCheck, title: "Offer Review", description: "Compare terms clearly" },
];

const features = [
  {
    icon: DollarSign,
    title: "Pricing Review",
    description: "Review comparable evidence and market conditions together to set a realistic asking price.",
  },
  {
    icon: Globe,
    title: "Thoughtful Presentation",
    description: "Prepare listing materials that present your property clearly to interested buyers.",
  },
  {
    icon: Users,
    title: "Buyer Enquiries",
    description: "Enquiries are reviewed and discussed with you so you can compare interest and terms.",
  },
  {
    icon: Clock,
    title: "Managed Process",
    description: "From preparation to closing, each step is planned and explained as it progresses.",
  },
  {
    icon: Shield,
    title: "Secure Transactions",
    description: "Offers, contracts and closing steps are handled through established legal processes.",
  },
  {
    icon: Headphones,
    title: "Dedicated Support",
    description: "Talk through questions and decisions with an agent throughout the sale.",
  },
];

const steps = [
  {
    title: "Request a review",
    description: "Share the basics about your property and what you are hoping to achieve.",
  },
  {
    title: "Property assessment",
    description: "Walk through the property with your agent and review condition, presentation and pricing evidence together.",
  },
  {
    title: "Prepare and present",
    description: "Get the property ready to show, with listing materials that present it clearly and honestly.",
  },
  {
    title: "Offers and negotiation",
    description: "Review each offer with your agent, compare terms, and negotiate with a clear picture of your options.",
  },
  {
    title: "Closing",
    description: "Complete the legal and closing steps with guidance at each stage.",
  },
];

const inputClass =
  "w-full rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none";

export default function ATRSellPage() {
  const [submitted, setSubmitted] = useState(false);

  return (
    <div className="min-h-screen bg-[#0a1628] text-white">
      <section className="bg-gradient-to-b from-[#0f2040] to-[#0a1628] py-20">
        <div className="mx-auto max-w-7xl px-6 text-center">
          <Badge className="mb-6 border-amber-400/30 bg-amber-400/10 text-amber-300">
            <Home className="mr-2 h-4 w-4" /> Agent-led selling support
          </Badge>
          <h1 className="mx-auto max-w-4xl text-4xl font-bold leading-tight md:text-6xl">
            Sell Your Property <span className="text-amber-400">with an Agent Beside You</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-300">
            Prepare your property for sale, review pricing with an agent, and manage
            enquiries and offers with support at each step, from the first walk-through
            to closing.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Button asChild size="lg" className="bg-amber-500 text-slate-950 hover:bg-amber-400">
              <Link href="/atr/contact">
                Talk to an Agent <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10">
              <Link href="/atr/schedule">
                <Calendar className="mr-2 h-4 w-4" /> Schedule a Conversation
              </Link>
            </Button>
          </div>
          <div className="mx-auto mt-14 grid max-w-4xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {highlights.map((item) => (
              <div key={item.title} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <item.icon className="mx-auto mb-3 h-7 w-7 text-amber-400" />
                <div className="font-semibold">{item.title}</div>
                <div className="mt-1 text-sm text-slate-300">{item.description}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="pb-16">
        <div className="mx-auto max-w-7xl px-6">
          <AutoplayVideo
            src="/images/platform/atr-sell.mp4"
            poster="/images/platform/atr-sell.jpg"
            label="Agent preparing a property for sale with the homeowner"
            className="aspect-video w-full rounded-2xl object-cover"
          />
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-12 text-center">
            <h2 className="text-3xl font-bold md:text-4xl">How We Support Your Sale</h2>
            <p className="mx-auto mt-4 max-w-2xl text-slate-300">
              Practical help at each stage, explained in plain language.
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
        </div>
      </section>

      <section className="bg-[#0f2040]/60 py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-12 text-center">
            <h2 className="text-3xl font-bold md:text-4xl">How Selling Works</h2>
            <p className="mx-auto mt-4 max-w-2xl text-slate-300">
              A guided process, from the first review to closing.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-5">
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
          <div className="grid gap-10 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <h2 className="text-3xl font-bold">Request a Selling Review</h2>
              <p className="mt-3 text-slate-300">
                Share a few details about your property and an agent will be in touch to
                discuss next steps.
              </p>
              {submitted ? (
                <Card className="mt-8 border-amber-400/30 bg-amber-400/10 text-white">
                  <CardContent className="flex gap-4 p-6">
                    <CheckCircle className="h-6 w-6 shrink-0 text-amber-300" />
                    <p className="text-slate-200">
                      Thank you. Your selling review request has been received, and an
                      agent will be in touch to discuss next steps.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <form
                  className="mt-8 grid gap-5 sm:grid-cols-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    setSubmitted(true);
                  }}
                >
                  <div>
                    <label htmlFor="sell-name" className="mb-2 block text-sm font-medium">Full name</label>
                    <input id="sell-name" required placeholder="Your full name" className={inputClass} />
                  </div>
                  <div>
                    <label htmlFor="sell-email" className="mb-2 block text-sm font-medium">Email</label>
                    <input id="sell-email" type="email" required placeholder="you@example.com" className={inputClass} />
                  </div>
                  <div>
                    <label htmlFor="sell-phone" className="mb-2 block text-sm font-medium">Phone</label>
                    <input id="sell-phone" type="tel" placeholder="Your phone number" className={inputClass} />
                  </div>
                  <div>
                    <label htmlFor="sell-type" className="mb-2 block text-sm font-medium">Property type</label>
                    <select id="sell-type" className={inputClass} defaultValue="Residential">
                      <option>Residential</option>
                      <option>Commercial</option>
                      <option>Industrial</option>
                      <option>Mixed-Use</option>
                      <option>Land</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="sell-address" className="mb-2 block text-sm font-medium">Property address</label>
                    <input id="sell-address" required placeholder="Property address" className={inputClass} />
                  </div>
                  <div>
                    <label htmlFor="sell-price" className="mb-2 block text-sm font-medium">Asking price in mind</label>
                    <input id="sell-price" placeholder="Your asking price" className={inputClass} />
                  </div>
                  <div>
                    <label htmlFor="sell-size" className="mb-2 block text-sm font-medium">Property size</label>
                    <input id="sell-size" placeholder="Property size" className={inputClass} />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="sell-notes" className="mb-2 block text-sm font-medium">Anything we should know?</label>
                    <textarea id="sell-notes" rows={4} placeholder="Tell us about your property and your timeline" className={inputClass} />
                  </div>
                  <div className="sm:col-span-2">
                    <Button type="submit" size="lg" className="bg-amber-500 text-slate-950 hover:bg-amber-400">
                      Request a Review <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </div>
                </form>
              )}
            </div>
            <div>
              <Card className="border-white/10 bg-white/5 text-white">
                <CardHeader>
                  <CardTitle>What happens next?</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-4 text-sm text-slate-300">
                    <li className="flex gap-3">
                      <CheckCircle className="h-5 w-5 shrink-0 text-amber-400" />
                      An agent reviews the details you shared and gets in touch.
                    </li>
                    <li className="flex gap-3">
                      <CheckCircle className="h-5 w-5 shrink-0 text-amber-400" />
                      You walk through the property together and discuss presentation and pricing.
                    </li>
                    <li className="flex gap-3">
                      <CheckCircle className="h-5 w-5 shrink-0 text-amber-400" />
                      You decide on next steps with a clear picture of the process.
                    </li>
                  </ul>
                  <div className="mt-8 space-y-3">
                    <Button asChild className="w-full bg-amber-500 text-slate-950 hover:bg-amber-400">
                      <Link href="/atr/contact">Talk to an Agent</Link>
                    </Button>
                    <Button asChild variant="outline" className="w-full border-white/20 bg-transparent text-white hover:bg-white/10">
                      <Link href="/atr/buy">Explore Property Focus Areas</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
