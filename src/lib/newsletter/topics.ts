export const NEWSLETTER_TOPICS = {
  "business-security": "Business Security",
  "catalog-preflight": "Catalog Preflight",
  navigator: "Navigator",
  "atr-property": "ATR Property",
  "financial-shield": "Financial Shield",
  "gem-enterprise": "GEM Enterprise",
} as const;
export type NewsletterTopic = keyof typeof NEWSLETTER_TOPICS;
export const TOPIC_CONSENT_VERSION = "gem-today-topic-opt-in-v1";

export function parseNewsletterTopics(value: unknown): NewsletterTopic[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 6) return null;
  if (!value.every((id) => typeof id === "string" &&
      Object.prototype.hasOwnProperty.call(NEWSLETTER_TOPICS, id))) return null;
  const unique = new Set<NewsletterTopic>(value);
  if (unique.size !== value.length) return null;
  return (Object.keys(NEWSLETTER_TOPICS) as NewsletterTopic[]).filter((id) => unique.has(id));
}

// Catalog has a dedicated acquisition route. The general form can open the other
// campaigns independently; a typo or unexpected Catalog entry opens none.
export function parseGeneralNewsletterAvailability(value: string | undefined): NewsletterTopic[] {
  if (!value?.trim()) return [];
  const topics = parseNewsletterTopics(value.split(",").map((topic) => topic.trim()));
  return topics && !topics.includes("catalog-preflight") ? topics : [];
}
