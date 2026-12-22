import { NextResponse } from "next/server";
import { requirePlatformOwner, serverError } from "@/lib/api/auth-helpers";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// Matches the production Catalog confirmation contract. This is deliberately
// not the legacy general newsletter consent version.
const CATALOG_TOPIC = "catalog-preflight";
const TOPIC_CONSENT_VERSION = "gem-today-topic-opt-in-v1";

export async function GET() {
  const gate = await requirePlatformOwner();
  if (!gate.ok) return gate.response;
  try {
    const rows = await db.$queryRaw<{ count: number }[]>`
      SELECT count(*)::integer AS count
      FROM "newsletter_topic_grants" g
      WHERE g."topic" = ${CATALOG_TOPIC}
        AND g."consent_version" = ${TOPIC_CONSENT_VERSION}
        AND g."revoked_at" IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM "newsletter_topic_suppressions" s
          WHERE s."email" = g."email" AND s."topic" = g."topic"
        )
        AND NOT EXISTS (
          SELECT 1 FROM "communication_preferences" p
          WHERE p."channel" = 'EMAIL' AND p."purpose" = 'MARKETING'
            AND p."destinationNormalized" = g."email" AND p."status" <> 'ALLOWED'
        )
    `;
    if (typeof rows[0]?.count !== "number") return serverError("Catalog audience count unavailable.");
    return NextResponse.json(
      { eligibleCount: rows[0].count, delivery: "disabled" },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return serverError("Catalog audience count unavailable.");
  }
}
