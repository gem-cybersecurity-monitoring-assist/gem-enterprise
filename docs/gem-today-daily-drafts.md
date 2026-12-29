# GEM Today in Campaigns

- **New Campaign**: choose **Confirmed GEM newsletter subscribers**, enter the title, subject and content, review the branded preview and save a private draft.
- **Daily Newsletter Drafts**: Platform Owners can store one to ten custom templates and enable or pause rotation. The platform attempts one draft at 08:00 WAT (07:00 UTC) daily. It uses the next template in order, with no backfill and no outbound email, even if the same trigger runs twice.
- **Campaign Register → Edit draft**: edit either a manual or a generated newsletter draft. The editor checks for concurrent changes before saving.

## Preview and production checks

This change builds on the governed newsletter audience PR. Validate the additive Prisma migration on an isolated database and check that public/API database roles cannot read the scheduling table. Preview unauthenticated and non-owner rejection, owner save, duplicate ticks, draft editing and zero outbound messages. The schedule is paused unless the app setting is enabled **and** `GEM_NEWSLETTER_DRAFT_CRON_ENABLED=true` is configured with the existing `CRON_SECRET`. Verify plan limits within the deployed project's existing Vercel tier before promotion. Leave `GEM_NEWSLETTER_DELIVERY_ENABLED` off. Subscriber outreach, topic-specific targeting, branded production transport and send approval are separate from this draft scheduler. Pause the draft plan or unset its worker flag to stop generating new drafts; no existing drafts need to be deleted.

## First Catalog send

Choose the separate Catalog audience, load the prepared edition (or write your own), and save a private draft. This list is based on current confirmed Catalog consent. Revoked, topic-suppressed, and blocked marketing addresses are excluded. The general GEM newsletter list is never a fallback.

Catalog delivery remains off until explicitly configured. Confirm that Catalog signup, confirmation, and unsubscribe are ready and that the application DB role can read the eligibility and write only the needed opt-out token data, and execute the existing `gem_catalog_api.unsubscribe` routine. Use a separate Resend sending-only key for the verified GEM news domain, a separate server-side unsubscribe secret, a monitored marketing reply-to and postal address, a cap of 1–25, and an allowlist for the exact reviewed campaign ID. The switch `GEM_CATALOG_BROADCAST_ENABLED` and required governance flag must be on before the owner can approve the current draft and audience count in the editor. Use the dedicated `GEM_CATALOG_BROADCAST_RESEND_API_KEY`, `GEM_CATALOG_UNSUBSCRIBE_SECRET`, `GEM_CATALOG_BROADCAST_LIMIT`, and `GEM_CATALOG_BROADCAST_CAMPAIGN_ID` server variables. Never reuse the confirmation key or add credentials to Git.

The daily schedule still prepares drafts only. The first send requires an explicit owner decision. A duplicate attempt uses the existing immutable audience ledger and provider idempotency; an unclear provider result stays locked for reconciliation. Provider acceptance is not a guarantee of inbox delivery. Turning off the broadcast switch must not disable unsubscribe links in already-sent editions.
