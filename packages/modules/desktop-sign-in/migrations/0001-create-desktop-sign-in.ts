// the foreign keys lock accounts.users for a moment
const sql = `SET LOCAL lock_timeout = '5s';

CREATE SCHEMA desktop_sign_in;

-- one try to sign the app in, from the click until the app has its token
CREATE TABLE desktop_sign_in.link_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- sha256 of the app's secret as hex; the secret itself is never stored
  secret_hash char(64) NOT NULL UNIQUE,
  user_code char(8) NOT NULL UNIQUE,
  status varchar(16) NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'approved', 'denied', 'claimed')),
  -- who approved or denied it
  account_id uuid REFERENCES accounts.users(id) ON DELETE CASCADE,
  device_name varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  CHECK ((status = 'waiting') = (account_id IS NULL))
);

CREATE INDEX link_requests_created_idx ON desktop_sign_in.link_requests (created_at);

CREATE TABLE desktop_sign_in.tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- sha256 of the token as hex; the token itself is never stored
  token_hash char(64) NOT NULL UNIQUE,
  account_id uuid NOT NULL REFERENCES accounts.users(id) ON DELETE CASCADE,
  device_name varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  last_used_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  signed_out_at timestamptz
);

CREATE INDEX tokens_account_idx ON desktop_sign_in.tokens (account_id, created_at DESC);
`

export const createDesktopSignIn = {
  identity: 'desktop-sign-in/0001',
  predecessor: null,
  checksum: '41f5581ac014b7b6537585d5c002b1156e1ab5dfe90bad01c989cb04780bccc6',
  requires: ['accounts/0001'],
  sql,
} as const
