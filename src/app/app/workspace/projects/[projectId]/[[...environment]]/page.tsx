import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ProjectWorkspaceShell } from "@/components/workspace/ProjectWorkspaceShell";
import { ClientActivationStatusCard } from "@/components/workspace/ClientActivationStatusCard";
import { isPlatformOwnerRole, requireSession } from "@/lib/api/auth-helpers";
import { getClientActivationConfig } from "@/lib/clientActivation";
import { clientActivationHomes } from "@/lib/clientActivationTypes";
import {
  getOrganizationProjectWorkspace,
  OrganizationWorkspaceError,
  slugifyOrganization,
} from "@/lib/organizationWorkspace";
import { canOpenProjectEnvironment, isProjectEnvironment, projectEnvironments } from "@/lib/projectWorkspace";
import { hasDirectDatabaseConfiguration } from "@/lib/supabase-gateway";

export const metadata: Metadata = { title: "Project Workspace | GEM Enterprise", description: "Membership-scoped project operating workspace." };
export const dynamic = "force-dynamic";

export default async function ProjectWorkspacePage({params}:{params:Promise<{projectId:string;environment?:string[]}>}) {
  const gate = await requireSession();
  if (!gate.ok) redirect("/client-login?next=/app/workspace");
  if (gate.accountStatus !== "active") redirect("/client-login?status=account-review");
  const {projectId,environment:parts} = await params;
  const requested = parts?.[0] ?? "overview";
  if (parts && parts.length > 1 || !isProjectEnvironment(requested)) notFound();
  let context: Awaited<ReturnType<typeof getOrganizationProjectWorkspace>>;
  try {
    context = await getOrganizationProjectWorkspace(gate.session.userId, projectId);
  } catch (error) {
    // A real "not found / no membership" stays a 404. But when this session
    // has no direct database configuration (managed gateway mode), the
    // project record simply is not visible here — say that honestly with
    // the activation status and the way back, instead of a bare 404.
    const knownMissing =
      error instanceof OrganizationWorkspaceError &&
      (error.code === "PROJECT_NOT_FOUND" || error.code === "WORKSPACE_ACCESS_DENIED");
    if (knownMissing && hasDirectDatabaseConfiguration()) notFound();
    if (!hasDirectDatabaseConfiguration()) {
      const home =
        Object.values(clientActivationHomes).find(
          (candidate) => slugifyOrganization(candidate.projectName) === projectId,
        ) ?? null;
      const activationResult = home
        ? await getClientActivationConfig(home.slug)
        : null;
      return (
        <div className="mx-auto max-w-3xl space-y-6 py-8">
          <section className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.04] p-6">
            <h1 className="text-xl font-bold text-white">
              {home ? home.projectName : "Project workspace"}
            </h1>
            <p className="mt-3 text-sm leading-7 text-slate-300">
              This project record is not visible in this session, so it
              cannot be opened from here right now. Nothing is lost: the
              project lives in the client workspace, and its activation
              status is shown there and managed by the company super admin.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/app/workspace#client-activation"
                className="rounded-xl border border-cyan-400/25 bg-cyan-400/10 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-400/15"
              >
                Open the client workspace
              </Link>
              {isPlatformOwnerRole(gate.session.role) ? (
                <Link
                  href="/app/admin/client-activation"
                  className="rounded-xl border border-white/15 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08]"
                >
                  Client Activation — super-admin dashboard
                </Link>
              ) : null}
            </div>
          </section>
          {home && activationResult ? (
            <ClientActivationStatusCard
              home={home}
              result={activationResult}
              roleName="Workspace Admin"
              viewerIsSuperAdmin={isPlatformOwnerRole(gate.session.role)}
            />
          ) : null}
        </div>
      );
    }
    notFound();
  }
  const definition = projectEnvironments.find((item)=>item.id===requested);
  if (!definition || !canOpenProjectEnvironment(definition, context.permissions)) notFound();
  return <ProjectWorkspaceShell environment={requested} {...context}/>;
}
