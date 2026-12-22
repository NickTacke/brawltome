// the time the match lists sort by, and the days each patch came out, which it is worked out from. until the replay
// worker's next claim settles them, the matches here already go by when they were played, or read when no upload says.
// the default is for the release still serving during a deploy, which stores matches without it; the indexes on
// parsed_at stay for that release too
const sql = `SET LOCAL lock_timeout = '5s';

-- the days a patch may have come out on; the same day twice when it is known
CREATE TABLE replays.patch_releases (
  patch varchar(16) PRIMARY KEY,
  earliest_on date NOT NULL,
  latest_on date NOT NULL,
  CHECK (earliest_on <= latest_on)
);

-- from https://brawlhalla.wiki.gg/wiki/Patches, none of them before its notes on brawlhalla.com
INSERT INTO replays.patch_releases (patch, earliest_on, latest_on)
SELECT patch, released_on::date, released_on::date
FROM (
  VALUES
    ('8.00', '2023-10-11'), ('8.01', '2023-11-08'), ('8.02', '2023-11-29'), ('8.03', '2023-12-21'),
    ('8.04', '2024-01-31'), ('8.05', '2024-02-21'), ('8.06', '2024-03-20'), ('8.07', '2024-04-10'),
    ('8.08', '2024-05-01'), ('8.09', '2024-05-22'), ('8.10', '2024-06-12'), ('8.11', '2024-07-17'),
    ('8.12', '2024-08-07'), ('8.13', '2024-08-28'), ('8.14', '2024-09-25'), ('8.15', '2024-10-16'),
    ('9.00', '2024-11-06'), ('9.01', '2024-12-04'), ('9.02', '2025-01-15'), ('9.03', '2025-02-05'),
    ('9.04', '2025-03-05'), ('9.05', '2025-03-26'), ('9.06', '2025-04-30'), ('9.07', '2025-05-14'),
    ('9.08', '2025-06-04'), ('9.09', '2025-06-25'), ('9.10', '2025-07-30'), ('9.11', '2025-08-13'),
    ('9.12', '2025-09-17'), ('9.13', '2025-10-08'), ('10.00', '2025-11-05'), ('10.01', '2025-12-04'),
    ('10.02', '2026-01-21'), ('10.03', '2026-02-18'), ('10.04', '2026-03-18'), ('10.05', '2026-04-08'),
    ('10.06', '2026-04-29'), ('10.07', '2026-05-20'), ('10.08', '2026-06-17'), ('10.09', '2026-07-29'),
    ('10.10', '2026-08-19'), ('10.11', '2026-09-16'), ('11.00', '2026-10-14'), ('11.01', '2026-11-18'),
    ('11.02', '2026-12-09')
) AS known (patch, released_on);

ALTER TABLE replays.matches ADD COLUMN listed_at timestamptz;
UPDATE replays.matches SET listed_at = coalesce(played_at, parsed_at);
ALTER TABLE replays.matches
  ALTER COLUMN listed_at SET DEFAULT clock_timestamp(),
  ALTER COLUMN listed_at SET NOT NULL;

CREATE INDEX replays_matches_listed_idx ON replays.matches (listed_at DESC, id DESC) WHERE merged_into IS NULL;
CREATE INDEX replays_matches_queue_listed_idx ON replays.matches (list_queue, listed_at DESC, id DESC)
  WHERE merged_into IS NULL;

INSERT INTO replays.maintenance (name, last_run_at) VALUES ('patch-releases', 'epoch');
`

export const addListedAt = {
  identity: 'replays/0013',
  predecessor: 'replays/0012',
  checksum: '045fa19ad2fee8e9e927c0cc02b83f0b62edee5d8bd8e2a11baad0e704153e15',
  requires: [],
  sql,
} as const
