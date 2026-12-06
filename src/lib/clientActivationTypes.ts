export const clientActivationStatuses = [
  "NOT_CONFIGURED",
  "ACTIVATION_PENDING",
  "ACTIVATED",
  "CLOSED",
] as const;

export type ClientActivationStatus =
  (typeof clientActivationStatuses)[number];

export interface ClientActivationConfig {
  slug: string;
  clientName: string;
  status: ClientActivationStatus;
  noticeTitle: string;
  noticeBody: string;
  pendingTitle: string;
  pendingBody: string;
  closureTitle: string;
  closureBody: string;
  contactEmail: string;
}

export type ClientActivationConfigSource = "database" | "default";

export interface ClientActivationConfigResult {
  config: ClientActivationConfig;
  source: ClientActivationConfigSource;
  /** True when a direct database connection is configured in this session. */
  storageConfigured: boolean;
}

/**
 * Long-term home of each client activation page: the client project it
 * belongs to, so the status can be found from the super-admin dashboard
 * and inside the client's own workspace — not only on the public page.
 */
export interface ClientActivationHome {
  slug: string;
  clientName: string;
  projectName: string;
  publicPath: string;
  adminPath: string;
  workspacePath: string;
}

export const clientActivationHomes: Record<string, ClientActivationHome> = {
  leonard: {
    slug: "leonard",
    clientName: "Leonard",
    projectName: "Infinite Wealth & Well-Being",
    publicPath: "/client/leonard",
    adminPath: "/app/admin/client-activation",
    workspacePath: "/app/workspace#client-activation",
  },
};

export function getClientActivationHome(
  slug: string,
): ClientActivationHome | null {
  return clientActivationHomes[slug] ?? null;
}

/** Find the activation home for a workspace project, by exact project name. */
export function getClientActivationHomeForProject(
  projectName: string,
): ClientActivationHome | null {
  return (
    Object.values(clientActivationHomes).find(
      (home) => home.projectName === projectName,
    ) ?? null
  );
}

/** Plain-words status label, for a common person reading the dashboard. */
export function clientActivationStatusLabel(
  status: ClientActivationStatus,
): string {
  switch (status) {
    case "ACTIVATED":
      return "Activated — access open";
    case "ACTIVATION_PENDING":
      return "Activation pending — bill being cleared";
    case "CLOSED":
      return "Closed";
    case "NOT_CONFIGURED":
    default:
      return "Not activated — access blocked until the bill is cleared";
  }
}
