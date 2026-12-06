import type { Metadata } from "next";
import { AlertTriangle, Mail, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getClientActivationConfig } from "@/lib/clientActivation";

export const metadata: Metadata = {
  title: "Client Account Activation",
  description:
    "GEM Cybersecurity & Monitoring Assist client account activation notice.",
  robots: {
    index: false,
    follow: false,
  },
};

// The page content is managed from the owner dashboard at
// /app/admin/client-activation; render per request so dashboard updates
// are what the client sees. Built-in defaults keep the page up when
// storage is not configured in the session.
export const dynamic = "force-dynamic";

export default async function LeonardClientActivationPage() {
  const result = await getClientActivationConfig("leonard");
  const config = result?.config;
  if (!config) {
    return null;
  }

  const pendingParagraphs = config.pendingBody
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <div
      className="min-h-screen bg-[hsl(var(--background))]"
      style={{ backgroundImage: "var(--gradient-mesh)" }}
    >
      <div className="border-b border-[hsl(var(--border))] bg-[hsl(var(--card)/0.5)]">
        <div className="mx-auto max-w-3xl px-6 py-16">
          <Badge
            variant="outline"
            className="mb-4 border-[hsl(var(--electric-cyan)/0.5)] text-xs font-medium uppercase tracking-widest text-[hsl(var(--electric-cyan))]"
          >
            GEM Cybersecurity &amp; Monitoring Assist
          </Badge>
          <h1 className="mb-4 text-4xl font-bold text-[hsl(var(--foreground))]">
            Client Account — {config.clientName}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[hsl(var(--foreground)/0.7)]">
            Welcome, {config.clientName}. This is your account page with GEM
            Cybersecurity &amp; Monitoring Assist, the company building and
            managing your platform. You are the owner of this platform, and
            your project, Infinite Wealth &amp; Well-Being, is the active project
            inside it. Your platform and workspace are ready to be reviewed —
            this page explains your account status and the one step needed
            before you can enter.
          </p>
        </div>
      </div>

      <main className="mx-auto max-w-3xl space-y-8 px-6 py-12">
        <section className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            <div className="space-y-2">
              <h2 className="text-lg font-semibold text-[hsl(var(--foreground))]">
                {config.noticeTitle}
              </h2>
              <p className="text-sm leading-relaxed text-[hsl(var(--foreground)/0.8)]">
                {config.noticeBody}
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold text-[hsl(var(--foreground))]">
            {config.pendingTitle}
          </h2>
          <div className="space-y-4 leading-relaxed text-[hsl(var(--foreground)/0.8)]">
            {pendingParagraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 64)}>{paragraph}</p>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold text-[hsl(var(--foreground))]">
            {config.closureTitle}
          </h2>
          <p className="leading-relaxed text-[hsl(var(--foreground)/0.8)]">
            {config.closureBody}
          </p>
        </section>

        <section className="rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.5)] p-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[hsl(var(--electric-cyan))]" />
            <div className="space-y-3">
              <h2 className="text-lg font-semibold text-[hsl(var(--foreground))]">
                Contact the company
              </h2>
              <p className="text-sm leading-relaxed text-[hsl(var(--foreground)/0.8)]">
                Reply to the email you received, or contact GEM
                Cybersecurity &amp; Monitoring Assist directly:
              </p>
              <a
                href={`mailto:${config.contactEmail}`}
                className="inline-flex items-center gap-2 text-sm font-medium text-[hsl(var(--electric-cyan))] hover:underline"
              >
                <Mail className="h-4 w-4" />
                {config.contactEmail}
              </a>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
