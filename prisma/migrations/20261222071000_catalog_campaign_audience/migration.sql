-- Existing rows retain their original audience and all other values.
ALTER TABLE "email_campaigns"
  ADD CONSTRAINT "email_campaigns_audience_catalog_check"
    CHECK ("audience" IN ('VERIFIED_USERS', 'GEM_NEWSLETTER', 'GEM_CATALOG_NEWSLETTER'));
ALTER TABLE "email_campaigns"
  DROP CONSTRAINT "email_campaigns_audience_check";
