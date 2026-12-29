-- Explicit owner operation, not a migration. Stage and verify before production.
-- Reuses Supabase Cron; no function, public route, additional provider or upgrade.
-- Run in the newsletter database as the role that owns the private tables.
BEGIN;
DO $preflight$
BEGIN
  IF to_regprocedure('cron.schedule(text,text,text)') IS NULL THEN
    RAISE EXCEPTION 'Newsletter retention requires existing pg_cron';
  END IF;
  IF to_regclass('public.newsletter_topic_confirmations') IS NULL
    OR to_regclass('public.newsletter_topic_confirmation_attempts') IS NULL THEN
    RAISE EXCEPTION 'Apply the reviewed topic migrations before scheduling retention';
  END IF;
  IF NOT has_table_privilege(current_user, 'public.newsletter_topic_confirmations', 'SELECT')
    OR NOT has_table_privilege(current_user, 'public.newsletter_topic_confirmations', 'DELETE')
    OR NOT has_table_privilege(current_user, 'public.newsletter_topic_confirmation_attempts', 'SELECT')
    OR NOT has_table_privilege(current_user, 'public.newsletter_topic_confirmation_attempts', 'DELETE') THEN
    RAISE EXCEPTION 'The cron role must have access to both private tables';
  END IF;
END
$preflight$;

-- A repeated install with the same job owner updates this named job.
SELECT cron.schedule('gem-today-topic-retention', '17 * * * *', $job$
SET statement_timeout = '10s';
WITH expired AS (
  SELECT token_hash
  FROM public.newsletter_topic_confirmations
  WHERE expires_at <= statement_timestamp()
  ORDER BY expires_at
  LIMIT 500 FOR UPDATE SKIP LOCKED
), old_attempts AS (
  SELECT ctid AS row_address
  FROM public.newsletter_topic_confirmation_attempts
  WHERE attempted_at <= statement_timestamp() - interval '24 hours'
  ORDER BY attempted_at
  LIMIT 500 FOR UPDATE SKIP LOCKED
), removed_confirmations AS (
  DELETE FROM public.newsletter_topic_confirmations AS pending
  USING expired
  WHERE pending.token_hash = expired.token_hash
  RETURNING 1
)
DELETE FROM public.newsletter_topic_confirmation_attempts AS attempt
USING old_attempts
WHERE attempt.ctid = old_attempts.row_address;
$job$);
COMMIT;
