export const CATALOG_CAMPAIGN_AUDIENCE = "GEM_CATALOG_NEWSLETTER";
export const MANUAL_CAMPAIGN_AUDIENCES = ["VERIFIED_USERS", "GEM_NEWSLETTER", CATALOG_CAMPAIGN_AUDIENCE] as const;
export type ManualCampaignAudience = (typeof MANUAL_CAMPAIGN_AUDIENCES)[number];

export function isNewsletterDraftAudience(audience: string): boolean {
  return audience === "GEM_NEWSLETTER" || audience === CATALOG_CAMPAIGN_AUDIENCE;
}
