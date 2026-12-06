import Link from "next/link";
import { ArrowRight, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  clientActivationStatusLabel,
  type ClientActivationConfigResult,
  type ClientActivationHome,
} from "@/lib/clientActivationTypes";

/**
 * Account activation status inside the client's own workspace.
 *
 * This is the long-term home of a client activation page: the same status
 * the super admin manages at /app/admin/client-activation and the client
 * reads on their public page, shown where the client project lives.
 * Before activation it explains, in plain words, that entry is blocked
 * until the outstanding bill is cleared. After activation it confirms the
 * client manages their project as workspace admin, under the company
 * super admin. Honest states only: when storage is not visible in this
 * session, the card says so instead of guessing.
 */
export function ClientActivationStatusCard({
  home,
  result,
  roleName,
  viewerIsSuperAdmin,
}: {
  home: ClientActivationHome;
  result: ClientActivationConfigResult;
  roleName: string;
  viewerIsSuperAdmin: boolean;
}) {
  const { config, storageConfigured } = result;
  const activated = config.status === "ACTIVATED";
  const closed = config.status === "CLOSED";

  return (
    <Card
      id="client-activation"
      className={
        activated
          ? "scroll-mt-20 border-emerald-400/25 bg-emerald-400/[0.04]"
          : "scroll-mt-20 border-amber-400/25 bg-amber-400/[0.04]"
      }
    >
      <CardHeader className="gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
              Account activation
            </p>
            <CardTitle className="mt-1 flex items-center gap-2 text-white">
              {activated ? (
                <ShieldCheck className="h-5 w-5 text-emerald-300" aria-hidden="true" />
              ) : (
                <LockKeyhole className="h-5 w-5 text-amber-300" aria-hidden="true" />
              )}
              {home.projectName}
            </CardTitle>
            <p className="mt-1 text-xs text-slate-500">
              Client project of {home.clientName} · managed from the company
              super-admin dashboard
            </p>
          </div>
          <Badge
            variant="outline"
            className={
              activated
                ? "w-fit border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                : "w-fit border-amber-400/30 bg-amber-400/10 text-amber-200"
            }
          >
            {clientActivationStatusLabel(config.status)}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {activated ? (
          <p className="text-sm leading-7 text-slate-300">
            Your account is activated and your access is open. You manage{" "}
            {home.projectName} here as the workspace admin ({roleName}),
            under the company super admin. Open the project below to review
            and run your workspace.
          </p>
        ) : closed ? (
          <p className="text-sm leading-7 text-slate-300">
            This account is closed. {config.noticeBody}
          </p>
        ) : (
          <>
            <p className="text-sm font-semibold text-white">{config.noticeTitle}</p>
            <p className="text-sm leading-7 text-slate-300">{config.noticeBody}</p>
            <p className="text-sm leading-7 text-slate-400">
              In plain words: your project is ready inside this workspace,
              but entry stays blocked until the outstanding bill is cleared.
              Once the payment is received and the company activates your
              account, you come in here and manage {home.projectName} as the
              workspace admin, under the company super admin.
            </p>
          </>
        )}

        {!storageConfigured ? (
          <p className="rounded-xl border border-white/10 bg-black/15 p-3 text-xs leading-5 text-slate-400">
            Live activation storage is not visible in this session, so the
            status above is the company&apos;s recorded default. It is shown
            honestly rather than guessed.
          </p>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <Link
            href={home.publicPath}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/25 bg-cyan-400/10 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-400/15"
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            Open the account page
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          {viewerIsSuperAdmin ? (
            <Link
              href={home.adminPath}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08]"
            >
              Manage in super-admin dashboard
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
