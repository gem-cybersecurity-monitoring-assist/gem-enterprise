import { createHmac } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getRequestContext, badRequest } from "@/lib/api/auth-helpers";
import { db } from "@/lib/db";
import { rateLimit, rateLimitedResponse } from "@/lib/api/rate-limit";
import { sendGemTodayConfirmation } from "@/lib/newsletter/confirmation-mail";
import { createNewsletterToken, hashNewsletterToken, newsletterSubscribeSchema } from "@/lib/newsletter/subscription";
import { parseCatalogSource } from "@/lib/newsletter/catalog-source";
import { parseNewsletterTopics, TOPIC_CONSENT_VERSION, type NewsletterTopic } from "@/lib/newsletter/topics";

import { getNewsletterTopicLinkOrigin, isNewsletterBrowserOriginAllowed } from "./topic-link-origin";

const headers = { "Cache-Control": "no-store" };
export async function handleTopicSignup(req: NextRequest, catalogOnly = false, openGeneral: readonly NewsletterTopic[] = []) {
  if (process.env.GEM_TODAY_TOPIC_SIGNUP_ENABLED !== "1") return new NextResponse(null, { status: 404, headers });
  if (!isNewsletterBrowserOriginAllowed(req)) return new NextResponse(null, { status: 403, headers });
  const { ipAddress } = getRequestContext(req);
  const limit = await rateLimit(ipAddress, { key: "newsletter:topics", windowMs: 3600000, max: 5 });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds, limit.unavailable);
  const body = await req.json().catch(() => null);
  const parsed = newsletterSubscribeSchema.safeParse(body);
  if (!parsed.success) return badRequest("Enter a valid email and affirm consent.");
  if (parsed.data.website?.trim()) {
    return NextResponse.json({ ok: true, state: "confirmation_required" }, { headers });
  }
  const topics = parseNewsletterTopics(body.topics);
  if (catalogOnly && (topics?.length !== 1 || topics[0] !== "catalog-preflight")) return badRequest("This form is for Catalog Preflight only.");
  const catalogSource = catalogOnly ? parseCatalogSource(body?.source) : null;
  if (!topics) return badRequest("Choose at least one distinct newsletter topic.");
  if (!catalogOnly && topics.some((topic) => !openGeneral.includes(topic))) return badRequest("Choose only currently available GEM Today topics.");
  const key = process.env.GEM_TODAY_CONFIRMATION_RESEND_API_KEY;
  const privacySalt = process.env.NEWSLETTER_PRIVACY_SALT?.trim();
  if (!key?.trim() || !privacySalt || privacySalt.length < 32) {
    return NextResponse.json({ ok: false, error: "Confirmation delivery is unavailable. Try again later." }, { status: 503, headers });
  }
  const token = createNewsletterToken();
  const tokenHash = hashNewsletterToken(token);
  const url = new URL("/api/newsletter/topics/confirm", getNewsletterTopicLinkOrigin());
  url.searchParams.set("token", token);
  try {
    const scope = createHmac("sha256", privacySalt)
      .update("gem-today-confirmation/v1:" + parsed.data.email, "utf8")
      .digest("hex");
    const result = await db.$queryRaw<{ reserved: boolean }[]>`
      SELECT public.reserve_newsletter_topic_confirmation(${scope}) AS reserved
    `;
    // Generic response avoids disclosing a recipient’s recent signup activity.
    if (result[0]?.reserved !== true) {
      return NextResponse.json({ ok: true, state: "confirmation_required" }, { headers });
    }
    await db.$executeRaw`
      INSERT INTO newsletter_topic_confirmations (token_hash, email, topics, consent_version, catalog_source)
      VALUES (${tokenHash}, ${parsed.data.email}, ${topics}::text[], ${TOPIC_CONSENT_VERSION}, ${catalogSource})
    `;
    const delivery = await sendGemTodayConfirmation({
      enabled: true, key, email: parsed.data.email, tokenHash, fetcher: fetch,
      topics, link: url,
    });
    if (delivery.outcome === "disabled" || delivery.outcome === "rejected") {
      await db.$executeRaw`DELETE FROM newsletter_topic_confirmations WHERE token_hash = ${tokenHash}`;
      return NextResponse.json({ ok: false, error: "Confirmation delivery is unavailable. Try again later." }, { status: 503, headers });
    }
    if (delivery.outcome === "uncertain") {
      return NextResponse.json({ ok: true, state: "delivery_uncertain" }, { status: 202, headers });
    }
    return NextResponse.json({ ok: true, state: "confirmation_required" }, { headers });
  } catch {
    return NextResponse.json({ ok: false, error: "Topic signup is unavailable. Try again later." }, { status: 503, headers });
  }
}
