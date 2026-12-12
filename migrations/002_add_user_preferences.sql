-- Up Migration
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS preferred_hour SMALLINT NOT NULL DEFAULT 9
    CHECK (preferred_hour >= 0 AND preferred_hour <= 23),
  ADD COLUMN IF NOT EXISTS last_sent_date DATE,
  ADD COLUMN IF NOT EXISTS summary_daily_limit SMALLINT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS summary_used_today SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS summary_last_reset DATE DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS referred_by BIGINT;

CREATE INDEX IF NOT EXISTS idx_users_active_hour
  ON users (preferred_hour)
  WHERE status = 'active';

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

-- Down Migration
DROP INDEX IF EXISTS idx_sent_articles_date;
DROP TABLE IF EXISTS sent_articles;
DROP INDEX IF EXISTS idx_users_active_hour;

ALTER TABLE users
  DROP COLUMN IF EXISTS referred_by,
  DROP COLUMN IF EXISTS summary_last_reset,
  DROP COLUMN IF EXISTS summary_used_today,
  DROP COLUMN IF EXISTS summary_daily_limit,
  DROP COLUMN IF EXISTS last_sent_date,
  DROP COLUMN IF EXISTS preferred_hour;