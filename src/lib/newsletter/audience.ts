import { db } from "@/lib/db";
import { NEWSLETTER_CONSENT_VERSION, NEWSLETTER_SOURCE, normalizeNewsletterEmail } from "./subscription";

type Recipient = { email: string };

// Only explicit and confirmed consent to the current GEM newsletter purpose qualifies.
// A website opt-in never changes a general marketing preference or an opt-out.
export async function listGemNewsletterRecipients() {
  return db.$queryRaw<Recipient[]>`
    SELECT n."email"
    FROM "newsletter_subscribers" n
    WHERE n."status" = 'active'
      AND n."source" = ${NEWSLETTER_SOURCE}
      AND n."consent_text_version" = ${NEWSLETTER_CONSENT_VERSION}
      AND n."confirmed_at" IS NOT NULL
      AND n."unsubscribed_at" IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM "communication_preferences" p
        WHERE p."channel" = 'EMAIL' AND p."purpose" = 'MARKETING'
          AND p."destinationNormalized" = n."email" AND p."status" <> 'ALLOWED'
      )
    ORDER BY n."email"
  `;
}

export async function isGemNewsletterRecipientAllowed(email: string) {
  const rows = await db.$queryRaw<Recipient[]>`
    SELECT n."email"
    FROM "newsletter_subscribers" n
    WHERE n."email" = ${normalizeNewsletterEmail(email)}
      AND n."status" = 'active'
      AND n."source" = ${NEWSLETTER_SOURCE}
      AND n."consent_text_version" = ${NEWSLETTER_CONSENT_VERSION}
      AND n."confirmed_at" IS NOT NULL
      AND n."unsubscribed_at" IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM "communication_preferences" p
        WHERE p."channel" = 'EMAIL' AND p."purpose" = 'MARKETING'
          AND p."destinationNormalized" = n."email" AND p."status" <> 'ALLOWED'
      )
    LIMIT 1
  `;
  return rows.length === 1;
}
