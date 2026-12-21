import { NextRequest, NextResponse } from "next/server";
import { handleTopicSignup } from "@/lib/newsletter/topic-signup-handler";

import { getOpenGeneralNewsletterTopics } from "@/lib/newsletter/topic-availability";

export function POST(req: NextRequest) {
  const open = getOpenGeneralNewsletterTopics();
  if (!open.length) return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return handleTopicSignup(req, false, open);
}
