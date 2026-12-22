export const CATALOG_SOURCES = ["gem-demo", "agency-referral", "direct"] as const;
export type CatalogSource = (typeof CATALOG_SOURCES)[number];

// Attribution labels, not authenticated referrals. Never retain unrecognized query text.
export function parseCatalogSource(value: unknown): CatalogSource {
  return value === "gem-demo" || value === "agency-referral" ? value : "direct";
}
