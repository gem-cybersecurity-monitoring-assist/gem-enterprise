"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { HubSectionHeader } from "@/components/hub/HubSectionHeader";
import { OpportunityCard } from "@/components/hub/OpportunityCard";
import { AccessRequestCTA } from "@/components/hub/AccessRequestCTA";
import { OPPORTUNITIES } from "@/lib/hub/mock-data";
import { cn } from "@/lib/utils";

const SECTORS = ["All", "Logistics", "Real Estate", "Compliance", "Private Credit", "Infrastructure", "Distribution"];
const TYPES = ["All", "Capital", "Acquisition", "Partnership", "Mandate", "Secondary"];

export default function OpportunitiesPage() {
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState("All");
  const [type, setType] = useState("All");

  const filtered = useMemo(() => {
    const seen = new Set<string>();
    return OPPORTUNITIES.filter((o) => {
      if (sector !== "All" && o.sector !== sector) return false;
      if (type !== "All" && o.type !== type) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        const matches =
          o.sector.toLowerCase().includes(q) ||
          o.region.toLowerCase().includes(q) ||
          o.type.toLowerCase().includes(q);
        if (!matches) return false;
      }
      const key = `${o.type}|${o.sector}|${o.region}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [query, sector, type]);

  return (
    <>
      {/* Header */}
      <section className="border-b border-white/[0.06]">
        <div className="mx-auto max-w-screen-xl px-4 py-12 sm:px-6 lg:px-8">
          <HubSectionHeader
            eyebrow="Opportunities"
            title={<>Opportunity focus areas for members</>}
            description="Member introductions across capital, mandates and partnerships, coordinated through GEM review. Filter by sector, region and type; membership is by request and review."
          />

          {/* Filter / search bar */}
          <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-white/[0.07] bg-[#0e1420] p-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/40"
                aria-hidden="true"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by sector, region, or type"
                aria-label="Search opportunity focus areas"
                className="h-10 border-white/10 bg-white/[0.02] pl-9 text-sm placeholder:text-white/35"
              />
            </div>

            {/* Filter chip groups */}
            <div className="flex flex-col gap-3 border-t border-white/[0.05] pt-3">
              <FilterChips
                label="Sector"
                options={SECTORS}
                value={sector}
                onChange={setSector}
              />
              <FilterChips
                label="Type"
                options={TYPES}
                value={type}
                onChange={setType}
              />
            </div>
            <div className="flex items-center justify-between border-t border-white/[0.05] pt-3 text-xs text-white/50">
              <span>
                Showing{" "}
                <span className="font-mono text-primary">{filtered.length}</span>{" "}
                focus areas
              </span>
              <span className="font-mono">Introductions by GEM review</span>
            </div>
          </div>
        </div>
      </section>

      {/* Focus areas */}
      <section className="mx-auto max-w-screen-xl px-4 py-12 sm:px-6 lg:px-8">
        <h2 className="mb-6 text-sm font-semibold uppercase tracking-widest text-white/50">
          Focus areas
        </h2>
        {filtered.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((op) => (
              <OpportunityCard key={op.id} opportunity={op} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/[0.07] bg-[#0e1420] px-8 py-12 text-center">
            <h3 className="text-base font-semibold text-foreground">
              No focus areas match these filters
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Adjust your filters to explore other sectors, regions and types.
            </p>
          </div>
        )}
      </section>

      <section className="mx-auto max-w-screen-xl px-4 pb-16 sm:px-6 lg:px-8">
        <AccessRequestCTA
          title="Request access to member opportunities"
          description="Opportunity introductions are coordinated through GEM review for members in good standing. Request access to begin the review; access is managed separately from GEM Enterprise sign-in."
          primaryLabel="Request Access"
          secondaryLabel="Member Login"
        />
      </section>
    </>
  );
}

// ─── Filter chips ──────────────────────────────────────────────────────────────
function FilterChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="min-w-16 font-mono text-[10px] font-semibold uppercase tracking-widest text-white/40">
        {label}
      </span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = value === opt;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onChange(opt)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                active
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "border-white/10 bg-white/[0.02] text-white/55 hover:border-white/20 hover:text-white"
              )}
              aria-pressed={active}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}
