import { createHash, createHmac } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export const CATALOG_TOPIC = "catalog-preflight";
export const CATALOG_FROM = "GEM Today <updates@news.gemcybersecurityassist.com>";
export const CATALOG_CONSENT = "gem-today-topic-opt-in-v1";
export const CATALOG_TOKEN = /^[A-Za-z0-9_-]{43}$/;

const eligible = Prisma.sql`g."topic" = ${CATALOG_TOPIC}
  AND g."consent_version" = ${CATALOG_CONSENT}
  AND g."revoked_at" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "newsletter_topic_suppressions" s
    WHERE s."email" = g."email" AND s."topic" = g."topic"
  )
  AND NOT EXISTS (
    SELECT 1 FROM "communication_preferences" p
    WHERE p."channel" = 'EMAIL' AND p."purpose" = 'MARKETING'
      AND p."destinationNormalized" = g."email" AND p."status" <> 'ALLOWED'
  )`;

export async function countCatalogRecipients() {
  const [row] = await db.$queryRaw<{ count: number }[]>`
    SELECT count(*)::integer AS count FROM "newsletter_topic_grants" g WHERE ${eligible}
  `;
  if (typeof row?.count !== "number") throw new Error("Catalog audience unavailable");
  return row.count;
}

export async function listCatalogRecipients(limit: number) {
  return db.$queryRaw<{ email: string }[]>`
    SELECT g."email" FROM "newsletter_topic_grants" g WHERE ${eligible}
    ORDER BY g."email" LIMIT ${limit + 1}
  `;
}

export async function isCatalogRecipientAllowed(email: string) {
  const [row] = await db.$queryRaw<{ allowed: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM "newsletter_topic_grants" g WHERE g."email" = ${email} AND ${eligible}
    ) AS allowed
  `;
  return row?.allowed === true;
}

export function catalogDeliveryConfig(postalAddress?: string, replyTo?: string) {
  const key = process.env.GEM_CATALOG_BROADCAST_RESEND_API_KEY?.trim();
  const linkSecret = process.env.GEM_CATALOG_UNSUBSCRIBE_SECRET?.trim();
  const limit = Number(process.env.GEM_CATALOG_BROADCAST_LIMIT);
  const authorizedCampaign = process.env.GEM_CATALOG_BROADCAST_CAMPAIGN_ID?.trim();
  if (process.env.GEM_CATALOG_BROADCAST_ENABLED !== "true"
    || !authorizedCampaign || !key || !linkSecret || linkSecret.length < 32
    || !postalAddress || !replyTo || !/^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(replyTo)
    || !Number.isSafeInteger(limit) || limit < 1 || limit > 25) return null;
  return { key, linkSecret, limit, authorizedCampaign };
}
export type CatalogDeliveryConfig = NonNullable<ReturnType<typeof catalogDeliveryConfig>>;

export function catalogDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function catalogUnsubscribeLink(linkSecret: string, campaignId: string, email: string) {
  // Deterministic per campaign/recipient, so a provider retry has the same payload.
  // The address is not encoded in the URL and only the token digest is stored.
  const token = createHmac("sha256", linkSecret)
    .update(JSON.stringify(["catalog-unsubscribe/v1", campaignId, email]))
    .digest("base64url");
  await db.$executeRaw`
    INSERT INTO "newsletter_topic_unsubscribe_tokens" ("token_hash","email","topic")
    VALUES (${catalogDigest(token)},${email},${CATALOG_TOPIC})
    ON CONFLICT ("token_hash") DO NOTHING
  `;
  const url = new URL("https://www.gemcybersecurityassist.com/api/newsletter/catalog-unsubscribe");
  url.searchParams.set("token", token);
  return url.toString();
}

export async function deliverCatalogEmail(
  config: CatalogDeliveryConfig,
  idempotencyKey: string,
  message: { to: string; subject: string; replyTo?: string; html: string; text: string; unsubscribe: string },
) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(12_000),
    headers: {
      Authorization: `Bearer ${config.key}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({
      from: CATALOG_FROM, to: [message.to], subject: message.subject, reply_to: message.replyTo,
      html: message.html, text: message.text,
      headers: {
        "List-Unsubscribe": `<${message.unsubscribe}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    }),
  });
  if (!response.ok) throw new Error(`Catalog provider did not confirm acceptance: HTTP ${response.status}`);
  const result: { id?: unknown } = await response.json();
  if (typeof result.id !== "string" || !result.id) throw new Error("Catalog provider receipt was missing");
  return result.id;
}
