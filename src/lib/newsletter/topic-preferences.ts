import { db } from "@/lib/db";
import { createNewsletterToken, hashNewsletterToken, normalizeNewsletterEmail } from "./subscription";
import { parseNewsletterTopics, type NewsletterTopic } from "./topics";

import { getNewsletterTopicLinkOrigin } from "./topic-link-origin";

export function topicUnsubscribeEnabled() {
  return process.env.GEM_TODAY_TOPIC_UNSUBSCRIBE_ENABLED === "1";
}

export function confirmationCleanupEnabled() {
  return process.env.GEM_TODAY_TOPIC_RETENTION_ENABLED === "1";
}

export const OPAQUE_TOPIC_TOKEN = /^[A-Za-z0-9_-]{43}$/;

// Local prerequisite only: callers must also enforce global and provider suppressions.
export async function hasActiveLocalTopicConsent(email: string, topic: NewsletterTopic): Promise<boolean> {
  if (!parseNewsletterTopics([topic])) return false;
  const destination = normalizeNewsletterEmail(email);
  const rows = await db.$queryRaw<{ eligible: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM newsletter_topic_grants g
      WHERE g.email = ${destination} AND g.topic = ${topic} AND g.revoked_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM newsletter_topic_suppressions s WHERE s.email = g.email AND s.topic = g.topic)
      AND NOT EXISTS (SELECT 1 FROM newsletter_subscribers l WHERE l.email = g.email AND l.status = 'unsubscribed')
    ) AS eligible
  `;
  return rows[0]?.eligible === true;
}

// Future provider adapter only. No sending or dispatch is done here.
export async function issueTopicUnsubscribeUrl(email: string, topic: NewsletterTopic): Promise<string | null> {
  if (!topicUnsubscribeEnabled() || !parseNewsletterTopics([topic])) return null;
  const destination = normalizeNewsletterEmail(email);
  const token = createNewsletterToken();
  const count = await db.$executeRaw`
    INSERT INTO newsletter_topic_unsubscribe_tokens (token_hash,email,topic)
    SELECT ${hashNewsletterToken(token)}, g.email, g.topic FROM newsletter_topic_grants g
    WHERE g.email = ${destination} AND g.topic = ${topic} AND g.revoked_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM newsletter_topic_suppressions s WHERE s.email = g.email AND s.topic = g.topic)
    AND NOT EXISTS (SELECT 1 FROM newsletter_subscribers l WHERE l.email = g.email AND l.status = 'unsubscribed')
  `;
  if (count !== 1) return null;
  const url = new URL("/api/newsletter/topics/unsubscribe", getNewsletterTopicLinkOrigin());
  url.searchParams.set("token", token);
  return url.toString();
}

export async function unsubscribeNewsletterTopic(token: string): Promise<boolean> {
  if (!topicUnsubscribeEnabled() || !OPAQUE_TOPIC_TOKEN.test(token)) return false;
  const rows = await db.$queryRaw<{ valid: boolean }[]>`
    WITH link AS (
      SELECT email,topic FROM newsletter_topic_unsubscribe_tokens
      WHERE token_hash = ${hashNewsletterToken(token)} AND expires_at > NOW()
    ), suppressed AS (
      INSERT INTO newsletter_topic_suppressions (email,topic)
      SELECT email,topic FROM link ON CONFLICT (email,topic) DO NOTHING
    ), revoked AS (
      UPDATE newsletter_topic_grants g SET revoked_at = NOW()
      FROM link l WHERE g.email = l.email AND g.topic = l.topic AND g.revoked_at IS NULL
    )
    SELECT EXISTS(SELECT 1 FROM link) AS valid
  `;
  return rows[0]?.valid === true;
}

// No endpoint, scheduler, or automatic invocation. Expired rows only, with a hard cap.
export async function deleteExpiredTopicConfirmations(limit = 100): Promise<number> {
  if (!confirmationCleanupEnabled()) return 0;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new RangeError("Limit must be 1 to 500");
  return db.$executeRaw`
    WITH expired AS (
      SELECT token_hash FROM newsletter_topic_confirmations
      WHERE expires_at <= NOW()
      ORDER BY expires_at, token_hash LIMIT ${limit}::int FOR UPDATE SKIP LOCKED
    )
    DELETE FROM newsletter_topic_confirmations c USING expired
    WHERE c.token_hash = expired.token_hash
  `;
}
