CREATE TABLE newsletter_topic_suppressions (
  email TEXT NOT NULL CHECK (email = lower(email)),
  topic TEXT NOT NULL CHECK (topic IN ('business-security','catalog-preflight','navigator','atr-property','financial-shield','gem-enterprise')),
  suppressed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (email, topic)
);
CREATE TABLE newsletter_topic_unsubscribe_tokens (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  email TEXT NOT NULL,
  topic TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '1 year'),
  FOREIGN KEY (email, topic) REFERENCES newsletter_topic_grants(email, topic) ON DELETE CASCADE
);
CREATE INDEX newsletter_topic_unsubscribe_tokens_expiry ON newsletter_topic_unsubscribe_tokens(expires_at);
ALTER TABLE newsletter_topic_suppressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE newsletter_topic_unsubscribe_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON newsletter_topic_suppressions, newsletter_topic_unsubscribe_tokens FROM PUBLIC, anon, authenticated;
