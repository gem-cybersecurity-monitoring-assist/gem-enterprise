import { NextRequest, NextResponse } from "next/server";
import { handleTopicSignup } from "@/lib/newsletter/topic-signup-handler";

export function POST(req: NextRequest) {
  if (process.env.GEM_CATALOG_NEWSLETTER_ENABLED !== "1" || process.env.GEM_TODAY_TOPIC_UNSUBSCRIBE_ENABLED !== "1") {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return handleTopicSignup(req, true);
}
