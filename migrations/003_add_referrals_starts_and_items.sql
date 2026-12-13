-- 1. Add profile, stars, and referral columns to users table
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS referral_code VARCHAR(16) UNIQUE,
  ADD COLUMN IF NOT EXISTS stars_balance INTEGER NOT NULL DEFAULT 0 CHECK (stars_balance >= 0),
  ADD COLUMN IF NOT EXISTS total_referrals INTEGER NOT NULL DEFAULT 0 CHECK (total_referrals >= 0),
  ADD COLUMN IF NOT EXISTS newsletters_received INTEGER NOT NULL DEFAULT 0 CHECK (newsletters_received >= 0);

-- Generate unique referral codes for existing users
UPDATE users
SET referral_code = 'PT' || UPPER(SUBSTRING(MD5(telegram_id::text || id::text || clock_timestamp()::text), 1, 6))
WHERE referral_code IS NULL;

ALTER TABLE users
  ALTER COLUMN referral_code SET NOT NULL;

-- 2. Create referrals table to track invitations and enforce one-time referral rules
CREATE TABLE IF NOT EXISTS referrals (
  id SERIAL PRIMARY KEY,
  inviter_telegram_id BIGINT NOT NULL REFERENCES users(telegram_id) ON DELETE CASCADE,
  invitee_telegram_id BIGINT UNIQUE NOT NULL REFERENCES users(telegram_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_no_self_referral CHECK (inviter_telegram_id <> invitee_telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_referrals_inviter ON referrals(inviter_telegram_id);

-- 3. Ensure sent_articles supports raw_content for on-demand AI deep summaries
CREATE TABLE IF NOT EXISTS sent_articles (
  id SERIAL PRIMARY KEY,
  newsletter_id INTEGER REFERENCES newsletters(id) ON DELETE CASCADE,
  newsletter_date DATE NOT NULL DEFAULT CURRENT_DATE,
  category VARCHAR(50) NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  url TEXT NOT NULL,
  raw_content TEXT,
  ai_deep_summary TEXT,
  helpful_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE sent_articles
  ADD COLUMN IF NOT EXISTS raw_content TEXT;

CREATE INDEX IF NOT EXISTS idx_sent_articles_newsletter_id ON sent_articles(newsletter_id);