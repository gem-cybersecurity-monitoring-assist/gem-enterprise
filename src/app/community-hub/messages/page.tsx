import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  FileText,
  Lock,
  MessageSquare,
  ShieldCheck,
} from "lucide-react";

import { AccessRequestCTA } from "@/components/hub/AccessRequestCTA";
import { HubSectionHeader } from "@/components/hub/HubSectionHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const MEMBER_WORKSPACE_URL =
  "https://gem-community-operations.p6kwdvjbpp.chatgpt.site/community";

const MESSAGING_POINTS = [
  {
    icon: MessageSquare,
    title: "Conversations in the workspace",
    description:
      "Members message one another inside the member workspace, alongside the rest of their community activity.",
  },
  {
    icon: FileText,
    title: "Document sharing",
    description:
      "Documents shared between members are exchanged inside the member workspace rather than through this hub page.",
  },
  {
    icon: Lock,
    title: "Separate sign-in",
    description:
      "The member workspace uses its own sign-in, and access to it is managed separately from this site.",
  },
  {
    icon: ShieldCheck,
    title: "Eligibility and moderation",
    description:
      "Messaging is available to members, and conversations are subject to the community eligibility requirements and moderation.",
  },
];

export default function MessagesPage() {
  return (
    <div className="space-y-10">
      <HubSectionHeader
        eyebrow="Community Hub"
        title="Messages"
        description="Secure member conversations and document sharing take place inside the member workspace. This page explains how messaging works for members and how to reach it."
      />

      <section
        aria-labelledby="member-messaging-heading"
        className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8"
      >
        <div className="max-w-3xl space-y-5">
          <Badge variant="secondary">Member workspace</Badge>
          <h2
            id="member-messaging-heading"
            className="text-2xl font-semibold tracking-tight text-white sm:text-3xl"
          >
            Member conversations happen in the workspace
          </h2>
          <p className="text-base leading-relaxed text-slate-300">
            Messaging is part of the member workspace, not this hub page.
            Members sign in to the workspace separately to hold secure member
            conversations and share documents with other members. Access to
            the workspace is managed separately, so reaching this page does
            not by itself open member messaging.
          </p>
          <p className="text-base leading-relaxed text-slate-300">
            If you are already a member, open the workspace to continue your
            conversations. If you are not yet a member, request access;
            eligibility requirements and moderation apply to member
            messaging.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Button asChild size="lg">
              <a
                href={MEMBER_WORKSPACE_URL}
                target="_blank"
                rel="noreferrer"
              >
                Open member workspace
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/request-access">
                Request access
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="how-messaging-works-heading"
        className="space-y-5"
      >
        <div>
          <h2
            id="how-messaging-works-heading"
            className="text-xl font-semibold text-white"
          >
            How messaging works for members
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
            Member messaging is an access-managed part of the community, with
            conversations and shared documents kept inside the member
            workspace.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {MESSAGING_POINTS.map((point) => {
            const Icon = point.icon;
            return (
              <article
                key={point.title}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
              >
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-300">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-semibold text-white">{point.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {point.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <AccessRequestCTA
        title="Continue in the member workspace"
        description="Members sign in to the workspace separately for secure member conversations and document sharing. If you do not yet have access, request access to be considered under the community eligibility requirements."
        primaryLabel="Open member workspace"
        primaryHref={MEMBER_WORKSPACE_URL}
        secondaryLabel="Request access"
        secondaryHref="/request-access"
      />
    </div>
  );
}
