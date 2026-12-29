import { NextRequest, NextResponse } from "next/server";
import { OPAQUE_TOPIC_TOKEN, topicUnsubscribeEnabled, unsubscribeNewsletterTopic } from "@/lib/newsletter/topic-preferences";

const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

export function GET(req: NextRequest) {
  if (!topicUnsubscribeEnabled()) return new NextResponse(null, { status: 404, headers });
  const token = req.nextUrl.searchParams.get("token") || "";
  if (!OPAQUE_TOPIC_TOKEN.test(token)) return new NextResponse("Invalid link.", { status: 400, headers });
  return new NextResponse(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Unsubscribe from this GEM Today topic</title><main><h1>Unsubscribe from this GEM Today topic</h1><p>Other topics and subscriptions are unchanged.</p><form method="post" action="/api/newsletter/topics/unsubscribe"><input type="hidden" name="token" value="${token}"><button type="submit" name="unsubscribe" value="yes">Unsubscribe from this topic</button></form></main></html>`, {
    headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
  });
}

export async function POST(req: NextRequest) {
  if (!topicUnsubscribeEnabled()) return new NextResponse(null, { status: 404, headers });
  const type = req.headers.get("content-type") || "";
  if (!type.startsWith("application/x-www-form-urlencoded") && !type.startsWith("multipart/form-data")) {
    return new NextResponse("Invalid unsubscribe request.", { status: 400, headers });
  }
  const form = await req.formData().catch(() => null);
  const mailbox = form?.get("List-Unsubscribe") === "One-Click";
  const token = mailbox ? req.nextUrl.searchParams.get("token") : form?.get("token");
  if ((!mailbox && form?.get("unsubscribe") !== "yes") || typeof token !== "string" || !OPAQUE_TOPIC_TOKEN.test(token)) {
    return new NextResponse("Invalid unsubscribe request.", { status: 400, headers });
  }
  try {
    if (!await unsubscribeNewsletterTopic(token)) {
      return new NextResponse("This link is invalid or expired.", { status: 400, headers });
    }
    return mailbox
      ? new NextResponse(null, { status: 204, headers })
      : new NextResponse("You are unsubscribed from this topic. Other subscriptions are unchanged.", { status: 200, headers });
  } catch {
    return new NextResponse("Could not save your preference. Please try again.", { status: 503, headers });
  }
}
