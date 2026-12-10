import Link from "next/link";
import { ArrowUpRight, Building2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { DirectoryMember } from "@/lib/hub/mock-data";

interface MemberCardProps {
  member: DirectoryMember;
  onIntro?: (id: string) => void;
  compact?: boolean;
}

export function MemberCard({ member, compact = false }: MemberCardProps) {
  const { sector, tier } = member;

  return (
    <article
      className={cn(
        "group relative flex flex-col gap-4 rounded-2xl border border-white/[0.07] bg-[#0e1420] p-5 transition-all",
        "hover:border-primary/20 hover:bg-[#101826]",
        compact && "p-4"
      )}
    >
      <div className="flex items-start gap-3">
        <div className="relative shrink-0">
          <div
            aria-hidden="true"
            className="flex h-12 w-12 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-primary"
          >
            <Users className="h-5 w-5" />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {tier} members
            </h3>
            <Badge className="rounded-full border border-primary/25 bg-primary/8 font-mono text-[10px] uppercase tracking-wider text-primary/90">
              {tier}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            Membership by request and review
          </p>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-white/45">
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-3 w-3" aria-hidden="true" />
              {sector}
            </span>
          </div>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">
        Introductions to {tier.toLowerCase()} members in {sector} are
        coordinated through GEM review for members whose profile and activity
        fit.
      </p>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-white/[0.05] pt-3">
        <span className="text-xs text-white/45">Access managed separately</span>
        <Button
          asChild
          size="sm"
          className="h-8 bg-primary/10 text-xs font-semibold text-primary hover:bg-primary/15"
        >
          <Link href="/request-access">
            Request access
            <ArrowUpRight className="ml-1 h-3 w-3" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </article>
  );
}
