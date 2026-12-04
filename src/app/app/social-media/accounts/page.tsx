import { AlignableManualCard } from "@/components/social-media/AlignableManualCard";
import { hasScopedSocialTransactionalAuthority } from "@/lib/social-media/transactional-authority";
import Link from "next/link";
import { oauthByDestination, socialAccountsHref, socialChannels } from "@/lib/social-media/channel-routes";
import {
  BriefcaseBusiness,
  CheckCircle2,
  CircleOff,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { SocialConnectorPanel } from "@/components/social-media/SocialConnectorPanel";
import { SocialWorkspaceChooser } from "@/components/social-media/SocialWorkspaceChooser";
import { db } from "@/lib/db";
import { getGatewaySessionToken } from "@/lib/auth";
import { isAdminRole, requireSession } from "@/lib/api/auth-helpers";
import { workspaceGateway } from "@/lib/supabase-gateway";
import { resolveWorkspaceAccess, type AccessibleWorkspace } from "@/lib/workspaceAccess";
import { getSafeSocialOAuthReadiness } from "@/lib/social-media/oauth/readiness";
import {
  getSocialMediaProviderReadiness,
  type SocialMediaReadinessState,
} from "@/lib/social-media/providers";

function StatusBadge({ state }: { state: SocialMediaReadinessState }) {
  const configured = state !== "CONFIGURATION_REQUIRED";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] ${
        configured
          ? "border-amber-500/25 bg-amber-500/10 text-amber-300"
          : "border-rose-500/25 bg-rose-500/10 text-rose-300"
      }`}
    >
      {configured ? <LockKeyhole className="h-3.5 w-3.5" /> : <CircleOff className="h-3.5 w-3.5" />}
      {state.replaceAll("_", " ")}
    </span>
  );
}

export default async function SocialMediaAccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string | string[]; provider?: string | string[]; connectionState?: string | string[] }>;
}) {
  const gate = await requireSession();
  if (!gate.ok || gate.accountStatus !== "active") {
    redirect("/admin-login?next=/app/social-media/accounts");
  }

  const params = await searchParams;
  const requestedWorkspaceId = Array.isArray(params.workspace)
    ? params.workspace[0]?.trim() || null
    : params.workspace?.trim() || null;
  const usesGateway = gate.session.authSource === "supabase_gateway";
  const connectorBackendAvailable = !usesGateway || hasScopedSocialTransactionalAuthority();
  const gatewayToken =
    gate.session.authSource === "supabase_gateway"
      ? await getGatewaySessionToken()
      : null;
  const membershipResolution = gatewayToken
    ? await workspaceGateway<{ workspaces: AccessibleWorkspace[] }>("access", gatewayToken).then(
        ({ workspaces }) => ({
          workspaces,
          selected: requestedWorkspaceId
            ? workspaces.find((workspace) => workspace.id === requestedWorkspaceId) ?? null
            : workspaces[0] ?? null,
          requestedWorkspaceId,
          requestedDenied: Boolean(
            requestedWorkspaceId &&
              !workspaces.some((workspace) => workspace.id === requestedWorkspaceId),
          ),
        }),
      )
    : usesGateway
      ? { selected: null }
      : await resolveWorkspaceAccess(gate.session.userId, requestedWorkspaceId);
  let publishingWorkspace = membershipResolution.selected
    ? { id: membershipResolution.selected.id, name: membershipResolution.selected.name }
    : null;

  // Admin publishing is organization-scoped. Prefer the admin's organization,
  // then the canonical controlled-production workspace used by GEM/TokMetric.
  // This removes the dead-end manual workspace-ID requirement for GEM Admin.
  if (!usesGateway && !publishingWorkspace && isAdminRole(gate.session.role) && gate.session.organizationId) {
    publishingWorkspace = await db.workspace.findFirst({
      where: {
        ...(requestedWorkspaceId ? { id: requestedWorkspaceId } : {}),
        organizationId: gate.session.organizationId,
        organization: { status: "active" },
      },
      select: { id: true, name: true },
      orderBy: { id: "asc" },
    });
  }

  if (!usesGateway && !publishingWorkspace && isAdminRole(gate.session.role) && !requestedWorkspaceId) {
    const canonicalWorkspaceId =
      process.env.CONTENT_ORCHESTRATOR_WORKSPACE_ID?.trim();
    const serviceActorId =
      process.env.CONTENT_ORCHESTRATOR_ACTOR_ID?.trim();

    if (canonicalWorkspaceId && serviceActorId) {
      const serviceActor = await db.user.findFirst({
        where: {
          id: serviceActorId,
          status: "active",
          isActive: true,
          organizationId: { not: null },
        },
        select: { organizationId: true },
      });

      if (serviceActor?.organizationId) {
        publishingWorkspace = await db.workspace.findFirst({
          where: {
            id: canonicalWorkspaceId,
            organizationId: serviceActor.organizationId,
            organization: { status: "active" },
          },
          select: { id: true, name: true },
        });
      }
    }
  }

  const allProviders = getSocialMediaProviderReadiness().filter(({ id }) => id !== "YOUTUBE");
  const destination = allProviders.find((provider) => provider.id === params.provider);
  if (params.provider !== undefined && !destination) notFound();
  const providers = destination ? [destination] : allProviders;
  const oauthProviders = getSafeSocialOAuthReadiness().filter(
    (provider) => provider.provider !== "YOUTUBE" && (!destination || provider.provider === oauthByDestination[destination.id]),
  );
  const configured = providers.filter((provider) => provider.configurationReady).length;
  const connectedForWrites = providers.filter((provider) => provider.externalWriteAllowed).length;
  const accessibleWorkspaces = "workspaces" in membershipResolution
    ? membershipResolution.workspaces
    : [];

  return (
    <div className="space-y-6">
      <SocialWorkspaceChooser
        workspaces={accessibleWorkspaces}
        selectedId={publishingWorkspace?.id ?? null}
        destination={destination?.id}
      />
      <nav aria-label="Social account destinations" className="flex flex-wrap gap-2">
        <Link href={socialAccountsHref(undefined, requestedWorkspaceId)} aria-current={!destination ? "page" : undefined} className="rounded-lg border border-white/15 px-4 py-2 text-sm text-cyan-200">All accounts</Link>
        {socialChannels.map(({ id, label }) => (
          <Link key={id} href={socialAccountsHref(id, requestedWorkspaceId)} aria-current={destination?.id === id ? "page" : undefined} className="rounded-lg border border-white/15 px-4 py-2 text-sm text-cyan-200 aria-[current=page]:bg-cyan-400/15">{label}</Link>
        ))}
        <Link href={`${socialAccountsHref(undefined, requestedWorkspaceId)}#alignable`} className="rounded-lg border border-white/15 px-4 py-2 text-sm text-cyan-200">Alignable</Link>
      </nav>
      <section className="grid gap-4 lg:grid-cols-[1fr_0.7fr]">
        <article className="rounded-2xl border border-white/10 bg-card/75 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-cyan-300" />
            <h2 className="text-lg font-bold text-white">{destination ? `${destination.label} accounts` : "Connect business destinations"}</h2>
          </div>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">
            Authorize the exact Facebook Page, Instagram professional account, X account, LinkedIn organization,
            Nextdoor destination, TikTok account, or approved Indeed employer feed your team is
            permitted to manage. GEM uses provider authorization flows; account passwords are never entered here.
          </p>
        </article>
        <article className="rounded-2xl border border-emerald-500/15 bg-emerald-500/[0.05] p-5 sm:p-6">
          <div className="flex items-center gap-2 text-emerald-300">
            <ShieldCheck className="h-5 w-5" />
            <h2 className="font-semibold">Current readiness</h2>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/8 bg-black/10 p-3">
              <p className="text-xs uppercase tracking-wider text-slate-500">Configured</p>
              <p className="mt-2 text-2xl font-bold text-white">{configured}/{providers.length}</p>
            </div>
            <div className="rounded-xl border border-white/8 bg-black/10 p-3">
              <p className="text-xs uppercase tracking-wider text-slate-500">Live-ready</p>
              <p className="mt-2 text-2xl font-bold text-white">{connectedForWrites}</p>
            </div>
          </div>
        </article>
      </section>

      {!connectorBackendAvailable && oauthProviders.length > 0 ? (
        <p role="status" className="rounded-xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm text-amber-100">
          Account authorization is unavailable in this session. The social credential store requires a verified transactional backend for gateway sign-in.
        </p>
      ) : null}

      {params.connectionState === "connected" && connectorBackendAvailable ? (
        <p role="status" className="rounded-xl border border-emerald-400/25 p-4 text-sm text-emerald-200">
          Authorization returned. Check the saved destinations below to confirm which accounts were discovered.
        </p>
      ) : null}

      {connectorBackendAvailable && oauthProviders.length > 0 ? <SocialConnectorPanel
        key={`${publishingWorkspace?.id ?? ""}:${destination?.id ?? ""}`}
        destination={destination?.id}
        providers={oauthProviders}
        workspaceId={publishingWorkspace?.id ?? null}
        workspaceLabel={publishingWorkspace?.name ?? null}
        allowManualWorkspaceInput={false}
      /> : null}

      <section className="grid gap-4 lg:grid-cols-2">
        {!destination && <AlignableManualCard />}
        {providers.map((provider) => (
          <article key={provider.id} className="rounded-2xl border border-white/10 bg-card/75 p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div>
                <div className="flex items-center gap-2">
                  {provider.connectionMode === "EMPLOYER_FEED" ? (
                    <BriefcaseBusiness className="h-5 w-5 text-cyan-300" />
                  ) : (
                    <KeyRound className="h-5 w-5 text-cyan-300" />
                  )}
                  <h2 className="font-semibold text-white">{provider.label}</h2>
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-400">{provider.purpose}</p>
              </div>
              <StatusBadge state={provider.state} />
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {provider.supportedContent.map((contentType) => (
                <span
                  key={contentType}
                  className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-300"
                >
                  {contentType.replaceAll("_", " ")}
                </span>
              ))}
            </div>

            <div className="mt-4 space-y-2 text-xs text-slate-400">
              {provider.restrictions.map((restriction) => (
                <div key={restriction} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
                  <span>{restriction}</span>
                </div>
              ))}
            </div>

            {provider.platformApprovalRequired ? (
              <div className="mt-4 rounded-xl border border-amber-500/15 bg-amber-500/[0.05] p-3 text-xs text-amber-100/80">
                Platform approval: {provider.platformApprovalGranted ? "recorded" : "required before live activation"}
              </div>
            ) : null}

            {provider.missingConfiguration.length > 0 ? (
              <div className="mt-4 rounded-xl border border-rose-500/15 bg-rose-500/[0.05] p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-rose-300">
                  Owner configuration still required
                </p>
                <p className="mt-2 text-xs leading-5 text-rose-100/70">
                  Your administrator must complete the provider application configuration before an account can be authorized.
                </p>
              </div>
            ) : null}
          </article>
        ))}
      </section>
    </div>
  );
}
