import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { DAILY_PLAN_ID, dailyDraftPlan, selectDailyDraft } from "@/lib/newsletter/daily-drafts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(req.headers.get("authorization") ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (process.env.GEM_NEWSLETTER_DRAFT_CRON_ENABLED !== "true") {
    return NextResponse.json({ status: "disabled" });
  }
  try {
    const result = await db.$transaction(async (tx) => {
      const row = await tx.newsletterDraftPlan.findUnique({ where: { id: DAILY_PLAN_ID } });
      if (!row) return "no-plan";
      const parsed = dailyDraftPlan.safeParse({ enabled: row.enabled, templates: row.templates });
      if (!parsed.success) return "invalid-plan";
      const slot = selectDailyDraft({ ...parsed.data, lastDraftDay: row.lastDraftDay, nextIndex: row.nextIndex }, new Date());
      if (!slot) return "not-due";

      // Claim and create in the same transaction. A concurrent call or owner
      // edit invalidates the revision; a failed insert rolls back the claim.
      const claim = await tx.newsletterDraftPlan.updateMany({
        where: { id: row.id, revision: row.revision },
        data: { lastDraftDay: slot.day, nextIndex: slot.nextIndex, revision: { increment: 1 } },
      });
      if (claim.count !== 1) return "changed";
      await tx.emailCampaign.create({ data: { ...slot.draft, createdBy: row.updatedBy } });
      return "created";
    });
    return NextResponse.json({ status: result }, { status: result === "changed" ? 409 : result === "invalid-plan" ? 500 : 200 });
  } catch {
    return NextResponse.json({ error: "Draft creation failed" }, { status: 500 });
  }
}
