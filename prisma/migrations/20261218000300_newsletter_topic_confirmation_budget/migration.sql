-- Additive, private and off-path until the topic signup route calls it.
CREATE TABLE public.newsletter_topic_confirmation_attempts (
  recipient_key text NOT NULL CHECK (recipient_key ~ '^[0-9a-f]{64}$'),
  attempted_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX newsletter_topic_confirmation_attempts_time
  ON public.newsletter_topic_confirmation_attempts (attempted_at);
CREATE INDEX newsletter_topic_confirmation_attempts_recipient_time
  ON public.newsletter_topic_confirmation_attempts (recipient_key, attempted_at);
ALTER TABLE public.newsletter_topic_confirmation_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.newsletter_topic_confirmation_attempts FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.reserve_newsletter_topic_confirmation(p_recipient_key text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
DECLARE current_timepoint timestamptz;
BEGIN
  IF p_recipient_key IS NULL OR p_recipient_key !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
  -- All topic confirmation attempts share one lock; do not hold it across network I/O.
  PERFORM pg_advisory_xact_lock(342589012, 196482137);
  current_timepoint := clock_timestamp();
  DELETE FROM public.newsletter_topic_confirmation_attempts
    WHERE ctid IN (
      SELECT ctid FROM public.newsletter_topic_confirmation_attempts
      WHERE attempted_at <= current_timepoint - interval '24 hours'
      ORDER BY attempted_at LIMIT 100
    );
  IF EXISTS (
    SELECT 1 FROM public.newsletter_topic_confirmation_attempts
    WHERE recipient_key = p_recipient_key
      AND attempted_at > current_timepoint - interval '1 hour'
  ) THEN RETURN false; END IF;
  IF (
    SELECT count(*) FROM public.newsletter_topic_confirmation_attempts
    WHERE attempted_at > current_timepoint - interval '24 hours'
  ) >= 40 THEN RETURN false; END IF;
  INSERT INTO public.newsletter_topic_confirmation_attempts(recipient_key, attempted_at)
    VALUES (p_recipient_key, current_timepoint);
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.reserve_newsletter_topic_confirmation(text) FROM PUBLIC, anon, authenticated;
-- Preview acceptance must prove the actual application writer role can execute
-- this invoker function and access its table without granting public roles.
