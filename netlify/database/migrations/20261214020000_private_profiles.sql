CREATE TABLE finance_users (
  id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE,
  pin_hash text NOT NULL,
  is_admin boolean NOT NULL DEFAULT false,
  must_change_pin boolean NOT NULL DEFAULT true,
  disabled boolean NOT NULL DEFAULT false,
  auth_version integer NOT NULL DEFAULT 0,
  snapshot jsonb NOT NULL DEFAULT '{"transactions":[],"settings":{}}'::jsonb,
  version integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (username ~ '^[a-z0-9][a-z0-9_.-]{2,31}$')
);
CREATE UNIQUE INDEX finance_one_admin ON finance_users(is_admin) WHERE is_admin;
CREATE TABLE finance_sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES finance_users(id) ON DELETE CASCADE,
  auth_version integer NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX finance_sessions_owner ON finance_sessions(user_id);
CREATE TABLE finance_attempts (
  key text PRIMARY KEY,
  window_id bigint NOT NULL,
  attempts integer NOT NULL
);
