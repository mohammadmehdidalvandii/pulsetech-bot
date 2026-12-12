CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  telegram_id BIGINT UNIQUE NOT NULL,
  username VARCHAR(255),
  email VARCHAR(255) UNIQUE NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  delivery_channel VARCHAR(20) NOT NULL DEFAULT 'telegram'
    CHECK (delivery_channel IN ('telegram', 'email', 'both')),
  subscribed_categories TEXT[] NOT NULL
    DEFAULT ARRAY['ai', 'frontend', 'backend', 'devops', 'security', 'tools'],
  preferred_hour SMALLINT NOT NULL DEFAULT 9
    CHECK (preferred_hour >= 0 AND preferred_hour <= 23),
  last_sent_date DATE,
  summary_daily_limit SMALLINT NOT NULL DEFAULT 1,
  summary_used_today SMALLINT NOT NULL DEFAULT 0,
  summary_last_reset DATE DEFAULT CURRENT_DATE,
  referred_by BIGINT,
  consent_given BOOLEAN NOT NULL DEFAULT TRUE,
  consent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
CREATE INDEX IF NOT EXISTS idx_users_active_hour
  ON users (preferred_hour)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS newsletters (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  content_blocks JSONB NOT NULL,
  items_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sent_articles (
  id SERIAL PRIMARY KEY,
  newsletter_id INT REFERENCES newsletters(id) ON DELETE SET NULL,
  newsletter_date DATE NOT NULL DEFAULT CURRENT_DATE,
  category VARCHAR(32) NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  url TEXT NOT NULL,
  ai_deep_summary TEXT,
  helpful_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sent_articles_date
  ON sent_articles (newsletter_date);

CREATE TABLE IF NOT EXISTS deliveries (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  newsletter_id INT NOT NULL REFERENCES newsletters(id) ON DELETE CASCADE,
  channel VARCHAR(20) NOT NULL DEFAULT 'telegram'
    CHECK (channel IN ('telegram', 'email')),
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  retry_count INT NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ,
  last_error TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, newsletter_id, channel)
);

CREATE INDEX IF NOT EXISTS idx_deliveries_retry ON deliveries(status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_deliveries_channel_status ON deliveries(channel, status, next_retry_at);

CREATE TABLE IF NOT EXISTS system_events (
  id SERIAL PRIMARY KEY,
  event_type VARCHAR(100) NOT NULL,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_messages (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL
    REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  admin_reply TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'answered')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  answered_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_support_messages_user
  ON support_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_support_messages_status
  ON support_messages(status, created_at DESC);