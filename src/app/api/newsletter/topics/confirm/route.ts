import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashNewsletterToken } from "@/lib/newsletter/subscription";

import { getNewsletterTopicLinkOrigin, isNewsletterBrowserOriginAllowed } from "@/lib/newsletter/topic-link-origin";

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
export function GET(req: NextRequest) {
  if (process.env.GEM_TODAY_TOPIC_SIGNUP_ENABLED !== "1") return new NextResponse(null, { status: 404, headers });
  const token = req.nextUrl.searchParams.get("token") || "";
  if (!TOKEN.test(token)) return new NextResponse("Invalid link.", { status: 400, headers });
  return new NextResponse(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Confirm GEM Today topics</title><main><h1>Confirm your GEM Today topics</h1><p>This confirms only the topics listed in your confirmation email.</p><form method="post" action="/api/newsletter/topics/confirm"><input type="hidden" name="token" value="${token}"><button type="submit">Confirm selected topics</button></form></main></html>`, {
    headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
  });
}
export async function POST(req: NextRequest) {
  if (process.env.GEM_TODAY_TOPIC_SIGNUP_ENABLED !== "1") return new NextResponse(null, { status: 404, headers });
  if (!isNewsletterBrowserOriginAllowed(req)) return new NextResponse(null, { status: 403, headers });
  const form = await req.formData().catch(() => null);
  const token = form?.get("token");
  const finish = (status: string, catalog = false) => {
    const destination = new URL(catalog ? "/newsletter/catalog" : "/newsletter", getNewsletterTopicLinkOrigin());
    destination.searchParams.set("topic_confirmation", status);
    return NextResponse.redirect(destination, { status: 303, headers });
  };
  if (typeof token !== "string" || !TOKEN.test(token)) return finish("invalid");
  try {
    // New release requires migration before enabling this route in any environment.
    const rows = await db.$queryRaw<{ consumed: boolean; catalog: boolean }[]>`
      WITH claimed AS (
        DELETE FROM newsletter_topic_confirmations
        WHERE token_hash = ${hashNewsletterToken(token)} AND expires_at > NOW()
        RETURNING email, topics, consent_version, consent_at, catalog_source
      ), recorded AS (
        INSERT INTO newsletter_topic_grants (email, topic, consent_version, consent_at, catalog_source)
        SELECT c.email, t.topic, c.consent_version, c.consent_at, c.catalog_source
        FROM claimed c CROSS JOIN LATERAL unnest(c.topics) t(topic)
        WHERE NOT EXISTS (SELECT 1 FROM newsletter_subscribers n WHERE n.email = c.email AND n.status = 'unsubscribed')
          AND NOT EXISTS (SELECT 1 FROM newsletter_topic_suppressions s WHERE s.email = c.email AND s.topic = t.topic)
        ON CONFLICT (email, topic) DO NOTHING
      )
      SELECT EXISTS(SELECT 1 FROM claimed) AS consumed,
             EXISTS(SELECT 1 FROM claimed WHERE catalog_source IS NOT NULL) AS catalog
    `;
    return finish(rows[0]?.consumed ? "recorded" : "invalid", rows[0]?.catalog === true);
  } catch {
    return finish("unavailable");
  }
}
