BEGIN;

CREATE TABLE IF NOT EXISTS google_calendar_accounts (
    google_user_id              TEXT PRIMARY KEY,
    email                       VARCHAR(254) NOT NULL,
    refresh_token_ciphertext    TEXT NOT NULL,
    refresh_token_iv            VARCHAR(64) NOT NULL,
    refresh_token_tag           VARCHAR(64) NOT NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS google_calendar_sessions (
    session_hash        CHAR(64) PRIMARY KEY,
    google_user_id      TEXT NOT NULL REFERENCES google_calendar_accounts(google_user_id) ON DELETE CASCADE,
    expires_at          TIMESTAMPTZ NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_google_calendar_sessions_expiration
    ON google_calendar_sessions (expires_at);

COMMIT;
