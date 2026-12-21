CREATE TABLE newsletter_topic_confirmations (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  email TEXT NOT NULL CHECK (email = lower(email)),
  topics TEXT[] NOT NULL CHECK (
    cardinality(topics) BETWEEN 1 AND 6 AND
    topics <@ ARRAY['business-security','catalog-preflight','navigator','atr-property','financial-shield','gem-enterprise']::TEXT[]
  ),
  consent_version TEXT NOT NULL,
  consent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '1 hour')
);
CREATE INDEX newsletter_topic_confirmations_expiry ON newsletter_topic_confirmations (expires_at);
CREATE TABLE newsletter_topic_grants (
  email TEXT NOT NULL CHECK (email = lower(email)),
  topic TEXT NOT NULL CHECK (topic IN ('business-security','catalog-preflight','navigator','atr-property','financial-shield','gem-enterprise')),
  consent_version TEXT NOT NULL,
  consent_at TIMESTAMPTZ NOT NULL,
  confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  PRIMARY KEY (email, topic)
);
ALTER TABLE newsletter_topic_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE newsletter_topic_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON newsletter_topic_confirmations, newsletter_topic_grants FROM PUBLIC, anon, authenticated;
