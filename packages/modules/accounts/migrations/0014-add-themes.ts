// the new column has no default and the foreign key only checks an empty table, so accounts.users is locked for a moment
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE accounts.users ADD COLUMN selected_theme_id text;

CREATE TABLE accounts.themes (
  account_id uuid NOT NULL REFERENCES accounts.users(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  name text NOT NULL,
  page text NOT NULL CHECK (page ~ '^#[0-9a-f]{6}$'),
  accent text NOT NULL CHECK (accent ~ '^#[0-9a-f]{6}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, id)
);`

export const addThemes = {
  identity: 'accounts/0014',
  predecessor: 'accounts/0013',
  checksum: '530a55e8bc516fe53b6c85d212500d156914acf173d87bd9281405ff7f9875d3',
  sql,
} as const
