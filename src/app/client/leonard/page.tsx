import type { Metadata } from "next";
import { AlertTriangle, Mail, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Client Account Activation",
  description:
    "GEM Cybersecurity & Monitoring Assist client account activation notice.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function LeonardClientActivationPage() {
  return (
    <div className="min-h-screen bg-[hsl(var(--background))]">
      <div className="border-b border-[hsl(var(--border))] bg-[hsl(var(--card)/0.5)]">
        <div className="mx-auto max-w-3xl px-6 py-16">
          <Badge
            variant="outline"
            className="mb-4 border-[hsl(var(--electric-cyan)/0.5)] text-xs font-medium uppercase tracking-widest text-[hsl(var(--electric-cyan))]"
          >
            GEM Cybersecurity &amp; Monitoring Assist
          </Badge>
          <h1 className="mb-4 text-4xl font-bold text-[hsl(var(--foreground))]">
            Client Account — Leonard
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[hsl(var(--foreground)/0.7)]">
            This is your client account page with GEM Cybersecurity &amp;
            Monitoring Assist. Your account status is shown below.
          </p>
        </div>
      </div>

      <main className="mx-auto max-w-3xl space-y-8 px-6 py-12">
        <section className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            <div className="space-y-2">
              <h2 className="text-lg font-semibold text-[hsl(var(--foreground))]">
                Platform access not configured — urgent activation needed
              </h2>
              <p className="text-sm leading-relaxed text-[hsl(var(--foreground)/0.8)]">
                Leonard, your platform access has not been configured yet
                because your account activation is still pending. Activation
                is required before your workspace and services can be made
                available to you.
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold text-[hsl(var(--foreground))]">
            What is pending
          </h2>
          <div className="space-y-4 leading-relaxed text-[hsl(var(--foreground)/0.8)]">
            <p>
              Your <strong>$330 purchase</strong> remains pending. It has not
              completed through the payment profiles tried so far, over an
              extended period.
            </p>
            <p>
              To complete it, the company has already provided you with the
              payment information for payment through the Base wallet wire
              details supplied to you directly. Once that payment is
              received, your account activation can be completed and your
              platform access configured.
            </p>
            <p>
              We have not received a response from you since those details
              were provided. Please contact the company as soon as possible
              so we can finalise your payment and activate your account.
            </p>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold text-[hsl(var(--foreground))]">
            If we do not hear from you
          </h2>
          <p className="leading-relaxed text-[hsl(var(--foreground)/0.8)]">
            Accounts that remain inactive and unactivated may be closed and
            deleted. To keep your account and records with the company,
            please respond and complete your activation promptly.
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
                href="mailto:contact@gemcybersecurityassist.com"
                className="inline-flex items-center gap-2 text-sm font-medium text-[hsl(var(--electric-cyan))] hover:underline"
              >
                <Mail className="h-4 w-4" />
                contact@gemcybersecurityassist.com
              </a>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
