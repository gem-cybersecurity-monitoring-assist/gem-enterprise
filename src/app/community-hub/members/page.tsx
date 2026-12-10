"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { HubSectionHeader } from "@/components/hub/HubSectionHeader";
import { MemberCard } from "@/components/hub/MemberCard";
import { AccessRequestCTA } from "@/components/hub/AccessRequestCTA";
import { DIRECTORY_MEMBERS, type MemberTier } from "@/lib/hub/mock-data";
import { cn } from "@/lib/utils";

const TIERS: ("All" | MemberTier)[] = [
  "All",
  "Partner",
  "Operator",
  "Investor",
  "Client",
  "Advisor",
];

const SECTORS = [
  "All",
  "Private Credit",
  "Capital Markets",
  "Real Estate",
  "Infrastructure",
  "Legal",
  "Family Office",
  "Diversified",
  "Logistics",
  "Industrial",
];

export default function MembersPage() {
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState<"All" | MemberTier>("All");
  const [sector, setSector] = useState("All");

  const filtered = useMemo(() => {
    const seen = new Set<string>();
    return DIRECTORY_MEMBERS.filter((m) => {
      if (tier !== "All" && m.tier !== tier) return false;
      if (sector !== "All" && m.sector !== sector) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        const matches =
          m.tier.toLowerCase().includes(q) ||
          m.sector.toLowerCase().includes(q);
        if (!matches) return false;
      }
      const key = `${m.tier}|${m.sector}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [query, tier, sector]);

  return (
    <>
      <section className="border-b border-white/[0.06]">
        <div className="mx-auto max-w-screen-xl px-4 py-12 sm:px-6 lg:px-8">
          <HubSectionHeader
            eyebrow="Members"
            title={<>Member types and how membership works</>}
            description="Community membership is extended to members in good standing whose profile and activity fit the group. Membership is by request and review, and access is managed separately from GEM Enterprise sign-in."
          />

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Membership tiers" value={TIERS.length - 1} />
            <StatCard label="Sectors" value={SECTORS.length - 1} />
            <StatCard label="Access" value="By request" />
            <StatCard label="Introductions" value="GEM review" />
          </div>

          <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-white/[0.07] bg-[#0e1420] p-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/40"
                aria-hidden="true"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by tier or sector"
                aria-label="Search member types"
                className="h-10 border-white/10 bg-white/[0.02] pl-9 text-sm placeholder:text-white/35"
              />
            </div>
            <div className="flex flex-col gap-3 border-t border-white/[0.05] pt-3">
              <ChipGroup
                label="Tier"
                options={TIERS}
                value={tier}
                onChange={(v) => setTier(v as "All" | MemberTier)}
              />
              <ChipGroup
                label="Sector"
                options={SECTORS}
                value={sector}
                onChange={setSector}
              />
            </div>
            <p className="border-t border-white/[0.05] pt-3 text-xs text-white/50">
              Showing{" "}
              <span className="font-mono text-primary">{filtered.length}</span>{" "}
              member types. Introductions are coordinated through GEM review.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-screen-xl px-4 py-12 sm:px-6 lg:px-8">
        <h2 className="mb-6 text-sm font-semibold uppercase tracking-widest text-white/50">
          Member types
        </h2>
        {filtered.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((m) => (
              <MemberCard key={m.id} member={m} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/[0.07] bg-[#0e1420] px-8 py-12 text-center">
            <h3 className="text-base font-semibold text-foreground">
              No member types match these filters
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Adjust your filters to explore other tiers and sectors.
            </p>
          </div>
        )}
      </section>

      <section className="mx-auto max-w-screen-xl px-4 pb-16 sm:px-6 lg:px-8">
        <AccessRequestCTA
          title="Request membership"
          description="Community membership is by request and review. Eligibility, moderation and security controls apply to every community feature, and specialist AI access is assigned separately."
        />
      </section>
    </>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-[#0e1420] px-5 py-4">
      <p className="text-2xl font-bold text-white">{value}</p>
      <p className="mt-1 text-xs uppercase tracking-widest text-white/45">
        {label}
      </p>
    </div>
  );
}

function ChipGroup<T extends string>({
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
      <span className="min-w-14 font-mono text-[10px] font-semibold uppercase tracking-widest text-white/40">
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
