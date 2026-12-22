"use client";

import Link from "next/link";
import { ArrowUpRight, Building2, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Opportunity } from "@/lib/hub/mock-data";

interface OpportunityCardProps {
  opportunity: Opportunity;
  onSave?: (id: string) => void;
  saved?: boolean;
}

export function OpportunityCard({ opportunity }: OpportunityCardProps) {
  const { sector, region, type } = opportunity;

  return (
    <article className="group flex h-full flex-col gap-4 rounded-2xl border border-white/[0.07] bg-[#0e1420] p-6 transition-all hover:border-primary/25 hover:bg-[#101826]">
      <div className="flex flex-wrap items-center gap-2">
        <Badge className="rounded-full border border-primary/30 bg-primary/10 font-mono text-[10px] uppercase tracking-wider text-primary">
          {type}
        </Badge>
        <Badge className="rounded-full border border-white/10 bg-white/[0.03] font-mono text-[10px] uppercase tracking-wider text-white/60">
          Member focus
        </Badge>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-base font-semibold leading-snug text-foreground text-pretty">
          {sector} {type.toLowerCase()} focus
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Introductions in this focus area are coordinated through GEM review
          for members whose profile and activity fit.
        </p>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/50">
        <span className="inline-flex items-center gap-1">
          <Building2 className="h-3.5 w-3.5 text-white/40" aria-hidden="true" />
          {sector}
        </span>
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5 text-white/40" aria-hidden="true" />
          {region}
        </span>
      </div>

      <div className="mt-auto border-t border-white/[0.05] pt-4">
        <Link
          href="/request-access"
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary transition-all hover:gap-2"
        >
          Request introduction
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
