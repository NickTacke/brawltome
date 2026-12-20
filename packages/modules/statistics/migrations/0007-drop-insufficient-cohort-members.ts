// members of insufficient-evidence generations are never collected and took 16 GB. truncating and putting the 55k
// kept rows back logs only those rows and frees the files, where a delete would log all 50M and keep the 16 GB file
// locks cohort_members and collection_operations access exclusive for under a second (0.7 s on a 50M-row copy)
const sql = `SET LOCAL lock_timeout = '5s';

LOCK TABLE statistics.cohort_members, statistics.collection_operations IN ACCESS EXCLUSIVE MODE;

CREATE TEMPORARY TABLE kept_cohort_members ON COMMIT DROP AS
SELECT member.*
FROM statistics.cohort_members member
JOIN statistics.cohorts cohort ON cohort.id = member.cohort_id
LEFT JOIN statistics.cohort_generations generation ON generation.id = cohort.generation_id
WHERE cohort.generation_id IS NULL OR generation.evidence_state = 'ready';

-- truncate refuses a table another one references, so the collection operations key is dropped and added back
ALTER TABLE statistics.collection_operations DROP CONSTRAINT collection_operations_cohort_id_brawlhalla_id_fkey;
ALTER TABLE statistics.cohort_members DISABLE TRIGGER cohort_members_truncate_immutable;
TRUNCATE statistics.cohort_members;
ALTER TABLE statistics.cohort_members ENABLE TRIGGER cohort_members_truncate_immutable;

INSERT INTO statistics.cohort_members SELECT * FROM kept_cohort_members;

ALTER TABLE statistics.collection_operations
  ADD CONSTRAINT collection_operations_cohort_id_brawlhalla_id_fkey
  FOREIGN KEY (cohort_id, brawlhalla_id) REFERENCES statistics.cohort_members(cohort_id, brawlhalla_id);

ANALYZE statistics.cohort_members;`

export const dropInsufficientCohortMembers = {
  identity: 'statistics/0007',
  predecessor: 'statistics/0006',
  checksum: 'eb03169a82f87bc926c4dc1e39177f5c55c7517dff3f819b08661ad34e981d7e',
  sql,
} as const
