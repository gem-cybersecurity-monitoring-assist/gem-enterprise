# GEM Today in Campaigns

- **New Campaign**: choose **Confirmed GEM newsletter subscribers**, enter the title, subject and content, review the branded preview and save a private draft.
- **Daily Newsletter Drafts**: Platform Owners can store one to ten custom templates and enable or pause rotation. The platform attempts one draft at 08:00 WAT (07:00 UTC) daily. It uses the next template in order, with no backfill and no outbound email, even if the same trigger runs twice.
- **Campaign Register → Edit draft**: edit either a manual or a generated newsletter draft. The editor checks for concurrent changes before saving.

## Preview and production checks

This change builds on the governed newsletter audience PR. Validate the additive Prisma migration on an isolated database and check that public/API database roles cannot read the scheduling table. Preview unauthenticated and non-owner rejection, owner save, duplicate ticks, draft editing and zero outbound messages. The schedule is paused unless the app setting is enabled **and** `GEM_NEWSLETTER_DRAFT_CRON_ENABLED=true` is configured with the existing `CRON_SECRET`. Verify plan limits within the deployed project's existing Vercel tier before promotion. Leave `GEM_NEWSLETTER_DELIVERY_ENABLED` off. Subscriber outreach, topic-specific targeting, branded production transport and send approval are separate from this draft scheduler. Pause the draft plan or unset its worker flag to stop generating new drafts; no existing drafts need to be deleted.
