CREATE TABLE "newsletter_draft_plans" (
  "id" TEXT PRIMARY KEY,
  "enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "templates" JSONB NOT NULL,
  "nextIndex" INTEGER NOT NULL DEFAULT 0 CHECK ("nextIndex" >= 0),
  "lastDraftDay" TEXT,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

ALTER TABLE "newsletter_draft_plans" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "newsletter_draft_plans" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "newsletter_draft_plans" FROM anon;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "newsletter_draft_plans" FROM authenticated;
  END IF;
END $$;
