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
