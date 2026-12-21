ALTER TABLE public.newsletter_topic_confirmations ADD COLUMN catalog_source text
  CHECK (catalog_source IS NULL OR (catalog_source IN ('gem-demo','agency-referral','direct')
         AND topics = ARRAY['catalog-preflight']::text[]));
ALTER TABLE public.newsletter_topic_grants ADD COLUMN catalog_source text
  CHECK (catalog_source IS NULL OR (catalog_source IN ('gem-demo','agency-referral','direct')
         AND topic = 'catalog-preflight'));
