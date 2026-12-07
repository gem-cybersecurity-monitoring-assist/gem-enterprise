-- Older campaigns retain their original audience. No existing campaign becomes a newsletter.
ALTER TABLE "email_campaigns"
  ADD COLUMN "audience" TEXT NOT NULL DEFAULT 'VERIFIED_USERS',
  ADD CONSTRAINT "email_campaigns_audience_check"
    CHECK ("audience" IN ('VERIFIED_USERS', 'GEM_NEWSLETTER'));
