const sql = `SET LOCAL lock_timeout = '5s';

CREATE TABLE clans.ratings (
  clan_id integer PRIMARY KEY REFERENCES clans.clans(clan_id) ON DELETE CASCADE,
  rated_at timestamptz NOT NULL,
  rated_members integer NOT NULL CHECK (rated_members >= 0),
  average_rating integer CHECK (average_rating >= 0),
  valhallan integer NOT NULL CHECK (valhallan >= 0),
  diamond integer NOT NULL CHECK (diamond >= 0),
  platinum integer NOT NULL CHECK (platinum >= 0),
  gold integer NOT NULL CHECK (gold >= 0),
  silver_or_lower integer NOT NULL CHECK (silver_or_lower >= 0),
  top_player_id integer CHECK (top_player_id > 0),
  top_rating integer CHECK (top_rating >= 0),
  top_legend text,
  CHECK (rated_members = valhallan + diamond + platinum + gold + silver_or_lower),
  CHECK ((rated_members = 0) = (average_rating IS NULL)),
  CHECK ((rated_members = 0) = (top_player_id IS NULL)),
  CHECK ((rated_members = 0) = (top_rating IS NULL))
);`

// a new table only, so the release before this one runs unchanged against the migrated database
export const addClanRatings = {
  identity: 'clans/0008',
  predecessor: 'clans/0007',
  checksum: '1d847eff9b51e5fcda0b94c5437b6175d4006c5f8285a50cab317e423776499e',
  sql,
} as const
