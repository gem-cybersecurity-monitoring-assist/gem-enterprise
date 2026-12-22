import { z } from "zod";

export const DAILY_PLAN_ID = "gem-today";

export const draftTemplate = z.object({
  title: z.string().trim().min(1).max(160),
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(16_000),
}).strict();

export const dailyDraftPlan = z.object({
  enabled: z.boolean(),
  templates: z.array(draftTemplate).min(1).max(10),
}).strict();

export type DailyDraftPlan = z.infer<typeof dailyDraftPlan>;

export function selectDailyDraft(plan: DailyDraftPlan & { nextIndex: number; lastDraftDay: string | null }, now: Date) {
  // WAT is UTC+01:00. Use a calendar date, not a rolling 24-hour window.
  const local = new Date(now.getTime() + 3_600_000);
  const day = local.toISOString().slice(0, 10);
  if (!plan.enabled || local.getUTCHours() < 8 || (plan.lastDraftDay && plan.lastDraftDay >= day)) return null;
  const index = plan.nextIndex % plan.templates.length;
  const item = plan.templates[index];
  if (!item) return null;
  return {
    day,
    nextIndex: (index + 1) % plan.templates.length,
    draft: {
      subject: item.subject,
      body: item.body,
      id: `gem-today-daily-${day}`,
      title: `${item.title} · ${day}`,
      status: "DRAFT" as const,
      audience: "GEM_NEWSLETTER" as const,
    },
  };
}
