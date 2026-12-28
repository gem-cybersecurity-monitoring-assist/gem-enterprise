import { db } from "@/lib/db";
import { hasDirectDatabaseConfiguration } from "@/lib/supabase-gateway";
import {
  clientActivationStatuses,
  type ClientActivationConfig,
  type ClientActivationConfigResult,
  type ClientActivationStatus,
} from "@/lib/clientActivationTypes";

export {
  clientActivationHomes,
  clientActivationStatusLabel,
  clientActivationStatuses,
  getClientActivationHome,
  getClientActivationHomeForProject,
  type ClientActivationHome,
  type ClientActivationConfig,
  type ClientActivationConfigResult,
  type ClientActivationConfigSource,
  type ClientActivationStatus,
} from "@/lib/clientActivationTypes";

/**
 * Dashboard-managed client activation pages.
 *
 * A client activation page (for example /client/leonard) is configured from
 * the owner dashboard at /app/admin/client-activation. The configuration is
 * stored in the `client_activation_pages` table when a direct database
 * connection is configured. Gateway sessions have no direct DB config, so
 * reads fall back to the built-in defaults below — which are exactly the
 * content that was live before dashboard management existed — and writes
 * fail honestly instead of guessing state.
 */

export class ClientActivationStorageUnavailableError extends Error {
  constructor() {
    super(
      "Client activation storage is not visible in this session: no direct database configuration is available, so dashboard changes cannot be saved yet.",
    );
    this.name = "ClientActivationStorageUnavailableError";
  }
}

/**
 * Built-in defaults. These reproduce the page content that was live before
 * dashboard management, so the public page never breaks when storage is not
 * configured or has no row yet.
 */
export const clientActivationDefaults: Record<string, ClientActivationConfig> =
  {
    leonard: {
      slug: "leonard",
      clientName: "Leonard",
      status: "NOT_CONFIGURED",
      noticeTitle:
        "Platform access not configured — urgent activation needed",
      noticeBody:
        "Leonard, you are the owner of this platform. Your project, Infinite Wealth & Well-Being, is the active project inside it, and your platform and workspace are ready to be reviewed. However, your access is not yet activated: entry to your workspace is blocked until the outstanding bill is cleared. Once that payment is received, your account activation will be completed and you will be able to enter and review your workspace.",
      pendingTitle: "What is pending — the bill to clear",
      pendingBody:
        "The outstanding bill is your $330 purchase, which remains pending. It has not completed through the payment profiles tried so far, over an extended period.\n\nTo clear it, please pay invoice ZQAYSFMR-0004 ($330, due 6 January 2027) through this secure Stripe link: https://invoice.stripe.com/i/acct_1TkrtxCKnPeVL2Jw/live_YWNjdF8xVGtydHhDS25QZVZMMkp3LF9WcFZjcU1SSG5LSDluZ0lUNkoycTNTc2RFWFF5V2N5LDE4OTAyNTYzOA0200aIdWRgi9?s=ap\n\nOnce that payment clears, your account activation will be completed, your platform access configured, and your workspace opened for your review. Please contact the company if you need help completing it.",
      closureTitle: "If we do not hear from you",
      closureBody:
        "Accounts that remain inactive and unactivated may be closed and deleted, including access to Infinite Wealth & Well-Being. To keep your account, your project, and your records with the company, please respond and complete your activation promptly.",
      contactEmail: "contact@gemcybersecurityassist.com",
    },
  };

export function getClientActivationDefault(
  slug: string,
): ClientActivationConfig | null {
  return clientActivationDefaults[slug] ?? null;
}

/** Merge a stored row over the defaults; empty stored fields never blank the page. */
export function mergeClientActivationConfig(
  fallback: ClientActivationConfig,
  stored: Partial<ClientActivationConfig> | null | undefined,
): ClientActivationConfig {
  if (!stored) return fallback;
  const merged = { ...fallback };
  for (const key of Object.keys(fallback) as Array<
    keyof ClientActivationConfig
  >) {
    const value = stored[key];
    if (typeof value === "string" && value.trim().length > 0) {
      merged[key] = value as never;
    }
  }
  if (
    stored.status &&
    !(clientActivationStatuses as readonly string[]).includes(stored.status)
  ) {
    merged.status = fallback.status;
  }
  merged.slug = fallback.slug;
  return merged;
}

export async function getClientActivationConfig(
  slug: string,
): Promise<ClientActivationConfigResult | null> {
  const fallback = getClientActivationDefault(slug);
  if (!fallback) return null;

  const storageConfigured = hasDirectDatabaseConfiguration();
  if (!storageConfigured) {
    return { config: fallback, source: "default", storageConfigured };
  }

  try {
    const row = await db.clientActivationPage.findUnique({
      where: { slug },
    });
    if (!row) {
      return { config: fallback, source: "default", storageConfigured };
    }
    return {
      config: mergeClientActivationConfig(fallback, {
        slug: row.slug,
        clientName: row.clientName,
        status: row.status as ClientActivationStatus,
        noticeTitle: row.noticeTitle,
        noticeBody: row.noticeBody,
        pendingTitle: row.pendingTitle,
        pendingBody: row.pendingBody,
        closureTitle: row.closureTitle,
        closureBody: row.closureBody,
        contactEmail: row.contactEmail,
      }),
      source: "database",
      storageConfigured,
    };
  } catch (error) {
    // Storage configured but unreachable (for example the migration has not
    // been applied yet): keep the public page up on defaults, never guess.
    console.error("[client-activation] config read failed", error);
    return { config: fallback, source: "default", storageConfigured };
  }
}

export async function updateClientActivationConfig(
  slug: string,
  patch: Omit<ClientActivationConfig, "slug">,
  updatedById?: string | null,
): Promise<ClientActivationConfigResult> {
  const fallback = getClientActivationDefault(slug);
  if (!fallback) {
    throw new Error(`Unknown client activation page: ${slug}`);
  }
  if (!hasDirectDatabaseConfiguration()) {
    throw new ClientActivationStorageUnavailableError();
  }

  const row = await db.clientActivationPage.upsert({
    where: { slug },
    create: { slug, ...patch, updatedById: updatedById ?? null },
    update: { ...patch, updatedById: updatedById ?? null },
  });

  return {
    config: mergeClientActivationConfig(fallback, {
      slug: row.slug,
      clientName: row.clientName,
      status: row.status as ClientActivationStatus,
      noticeTitle: row.noticeTitle,
      noticeBody: row.noticeBody,
      pendingTitle: row.pendingTitle,
      pendingBody: row.pendingBody,
      closureTitle: row.closureTitle,
      closureBody: row.closureBody,
      contactEmail: row.contactEmail,
    }),
    source: "database",
    storageConfigured: true,
  };
}
