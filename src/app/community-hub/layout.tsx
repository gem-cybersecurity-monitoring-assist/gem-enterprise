import type { Metadata } from "next";
import type { ReactNode } from "react";
import { MemberWorkspaceShowcase } from "@/components/community/MemberWorkspaceShowcase";
import { HubShell } from "@/components/hub/HubShell";

export const metadata: Metadata = {
  title: {
    default: "GEM Community",
    template: "%s | GEM Community",
  },
  description:
    "The GEM Enterprise community: Strategic Circles, executive briefings, knowledge library, secure messaging and member opportunities. Membership is by request and review.",
};

export default function CommunityHubLayout({ children }: { children: ReactNode }) {
  return (
    <HubShell>
      <div className="mx-auto max-w-screen-xl px-4 py-8 sm:px-6 lg:px-8">
        <MemberWorkspaceShowcase />
      </div>
      {children}
    </HubShell>
  );
}
