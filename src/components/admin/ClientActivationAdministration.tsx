"use client";

import { useState } from "react";
import type {
  ClientActivationConfig,
  ClientActivationConfigResult,
  ClientActivationStatus,
} from "@/lib/clientActivationTypes";
import { clientActivationStatuses } from "@/lib/clientActivationTypes";

const statusLabels: Record<ClientActivationStatus, string> = {
  NOT_CONFIGURED: "Not configured — urgent activation needed",
  ACTIVATION_PENDING: "Activation pending",
  ACTIVATED: "Activated",
  CLOSED: "Closed",
};

const inputClassName =
  "w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-300/60";
const labelClassName =
  "block text-xs font-medium uppercase tracking-widest text-slate-400";

export function ClientActivationAdministration({
  initialResult,
}: {
  initialResult: ClientActivationConfigResult;
}) {
  const [config, setConfig] = useState<ClientActivationConfig>(
    initialResult.config,
  );
  const [source, setSource] = useState(initialResult.source);
  const [storageConfigured] = useState(initialResult.storageConfigured);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof ClientActivationConfig>(
    key: K,
    value: ClientActivationConfig[K],
  ) {
    setConfig((current) => ({ ...current, [key]: value }));
  }

  async function save() {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch("/api/admin/client-activation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const payload = (await response.json().catch(() => null)) as
        | (ClientActivationConfigResult & { error?: string })
        | null;
      if (!response.ok || !payload) {
        throw new Error(
          payload?.error ??
            "Unable to save the client activation configuration.",
        );
      }
      setConfig(payload.config);
      setSource(payload.source);
      setMessage(
        "Saved. The public client page now reads this configuration from the dashboard.",
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save the client activation configuration.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main
      className="min-h-screen px-6 py-12"
      style={{ backgroundImage: "var(--gradient-mesh)" }}
    >
      <div className="mx-auto max-w-3xl space-y-8">
      <header className="space-y-3">
        <p className="text-xs font-medium uppercase tracking-widest text-cyan-300">
          Admin Center
        </p>
        <h1 className="text-3xl font-bold text-slate-50">
          Client Activation Page — {config.clientName}
        </h1>
        <p className="text-sm leading-relaxed text-slate-400">
          This dashboard surface manages the public client page at{" "}
          <a
            href={`/client/${config.slug}`}
            className="text-cyan-300 hover:underline"
          >
            /client/{config.slug}
          </a>
          . Changes saved here are what the client sees.
        </p>
        <p className="text-xs text-slate-500">
          Current configuration source:{" "}
          {source === "database"
            ? "saved dashboard configuration"
            : "built-in defaults (the content live before dashboard management)"}
          .
        </p>
        {!storageConfigured ? (
          <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm leading-relaxed text-amber-200">
            Storage is not visible in this session: no direct database
            configuration is available, so changes cannot be saved yet. The
            public page keeps showing the built-in defaults until the
            database migration is applied and direct database configuration
            is present.
          </p>
        ) : null}
      </header>


      <section
        aria-label="What this page does"
        className="rounded-2xl border border-cyan-300/25 bg-white/[0.04] p-6 shadow-[0_0_40px_hsl(var(--electric-cyan)/0.12)]"
      >
        <h2 className="text-lg font-semibold text-slate-50">
          What this page does — in plain words
        </h2>
        <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-300">
          <p>
            This is the control page for {config.clientName}&rsquo;s account
            page — the page {config.clientName} opens from the link in the
            company email. Whatever is written here is what{" "}
            {config.clientName} sees there. {config.clientName} is the owner
            of his platform, and his project, Infinite Wealth &amp; Well-Being, is the
            active project inside it. The page explains this to him in plain
            words the moment he lands on it, so he understands what is going
            on without anyone having to explain it in chat.
          </p>
          <p>
            Right now the status says{" "}
            <strong className="text-slate-100">
              &ldquo;Platform access not configured — urgent activation
              needed.&rdquo;
            </strong>{" "}
            In plain words: {config.clientName}&rsquo;s platform and
            workspace are ready to be reviewed, but his access is blocked
            until the outstanding bill — the $330 purchase — is cleared.
            Once that payment is received, his account can be activated and
            he can enter and review his workspace. Until then,{" "}
            {config.clientName} cannot use the workspace or services.
          </p>
          <p>
            If you change the status or the wording below and save,{" "}
            {config.clientName}&rsquo;s public account page updates to match.
            Nothing here sends an email or takes a payment — this page only
            controls what the account page says.
          </p>
        </div>
      </section>

      <section className="space-y-5 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
        <div className="space-y-2">
          <label className={labelClassName} htmlFor="activation-status">
            Activation status
          </label>
          <select
            id="activation-status"
            className={inputClassName}
            value={config.status}
            onChange={(event) =>
              update("status", event.target.value as ClientActivationStatus)
            }
          >
            {clientActivationStatuses.map((status) => (
              <option key={status} value={status}>
                {statusLabels[status]}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label className={labelClassName} htmlFor="client-name">
            Client name
          </label>
          <input
            id="client-name"
            className={inputClassName}
            value={config.clientName}
            onChange={(event) => update("clientName", event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <label className={labelClassName} htmlFor="notice-title">
            Notice title
          </label>
          <input
            id="notice-title"
            className={inputClassName}
            value={config.noticeTitle}
            onChange={(event) => update("noticeTitle", event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <label className={labelClassName} htmlFor="notice-body">
            Notice text
          </label>
          <textarea
            id="notice-body"
            className={inputClassName}
            rows={4}
            value={config.noticeBody}
            onChange={(event) => update("noticeBody", event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <label className={labelClassName} htmlFor="pending-title">
            Pending section title
          </label>
          <input
            id="pending-title"
            className={inputClassName}
            value={config.pendingTitle}
            onChange={(event) => update("pendingTitle", event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <label className={labelClassName} htmlFor="pending-body">
            Pending section text (blank line between paragraphs)
          </label>
          <textarea
            id="pending-body"
            className={inputClassName}
            rows={8}
            value={config.pendingBody}
            onChange={(event) => update("pendingBody", event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <label className={labelClassName} htmlFor="closure-title">
            Closure section title
          </label>
          <input
            id="closure-title"
            className={inputClassName}
            value={config.closureTitle}
            onChange={(event) => update("closureTitle", event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <label className={labelClassName} htmlFor="closure-body">
            Closure section text
          </label>
          <textarea
            id="closure-body"
            className={inputClassName}
            rows={4}
            value={config.closureBody}
            onChange={(event) => update("closureBody", event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <label className={labelClassName} htmlFor="contact-email">
            Contact email
          </label>
          <input
            id="contact-email"
            type="email"
            className={inputClassName}
            value={config.contactEmail}
            onChange={(event) => update("contactEmail", event.target.value)}
          />
        </div>
      </section>

      {message ? (
        <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      <button
        type="button"
        onClick={save}
        disabled={saving}
        className="rounded-lg bg-cyan-400 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {saving ? "Saving…" : "Save to dashboard"}
      </button>
      </div>
    </main>
  );
}
