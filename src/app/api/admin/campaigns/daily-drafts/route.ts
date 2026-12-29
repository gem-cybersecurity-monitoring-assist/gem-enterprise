import { NextRequest, NextResponse } from "next/server";
import { badRequest, requirePlatformOwner, serverError } from "@/lib/api/auth-helpers";
import { db } from "@/lib/db";
import { DAILY_PLAN_ID, dailyDraftPlan } from "@/lib/newsletter/daily-drafts";

export const dynamic = "force-dynamic";

const select = { enabled: true, templates: true, lastDraftDay: true } as const;

export async function GET() {
  const gate = await requirePlatformOwner();
  if (!gate.ok) return gate.response;
  try {
    const plan = await db.newsletterDraftPlan.findUnique({ where: { id: DAILY_PLAN_ID }, select });
    return NextResponse.json({ plan, workerEnabled: process.env.GEM_NEWSLETTER_DRAFT_CRON_ENABLED === "true" && Boolean(process.env.CRON_SECRET) });
  } catch {
    return serverError();
  }
}

export async function PUT(req: NextRequest) {
  const gate = await requirePlatformOwner();
  if (!gate.ok) return gate.response;
  // Requiring a JSON request prevents a cross-site HTML form submission.
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return badRequest("Expected an application/json request");
  }
  const parsed = dailyDraftPlan.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("Add one to ten complete draft templates");
  const data = { enabled: parsed.data.enabled, templates: parsed.data.templates, updatedBy: gate.session.userId };
  try {
    const plan = await db.newsletterDraftPlan.upsert({
      where: { id: DAILY_PLAN_ID },
      create: { ...data, id: DAILY_PLAN_ID },
      update: { ...data, revision: { increment: 1 } },
      select,
    });
    return NextResponse.json({ plan });
  } catch {
    return serverError();
  }
}
