import type { MatchStringContract } from '@brawltome/contracts'
import { jsonb } from '@brawltome/foundation'
import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  date,
  doublePrecision,
  integer,
  pgSchema,
  primaryKey,
  smallint,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

// every column of each table the code uses, since tests/tables.test.ts compares them all with the database;
// defaults, checks, indexes and triggers stay in the migrations

export const replaysSchema = pgSchema('replays')

export type UploadRejection = { code: string }
export type JobFailure = { code: string; message: string }
export type WeaponStats = Record<string, Record<string, number>>
export type ArtFailure = { code: string; message: string }

export const replayFiles = replaysSchema.table('replay_files', {
  digest: varchar('digest', { length: 71 }).primaryKey(),
  byteSize: integer('byte_size').notNull(),
  patch: varchar('patch', { length: 16 }),
  // every site that sent it wants it kept off BrawlTome's pages; an upload on BrawlTome itself shows its match anyway
  isPrivate: boolean('is_private').notNull().default(false),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
})

export const uploads = replaysSchema.table('uploads', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull(),
  digest: varchar('digest', { length: 71 }).notNull(),
  byteSize: integer('byte_size').notNull(),
  fileName: varchar('file_name', { length: 255 }),
  byOperator: boolean('by_operator').notNull().default(false),
  status: varchar('status', { length: 16 }).notNull().default('queued'),
  rejection: jsonb<UploadRejection>('rejection'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  // when the file says its match was played; null when it doesn't, or can't be right
  playedAt: timestamp('played_at', { withTimezone: true }),
})

export const jobs = replaysSchema.table('jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  digest: varchar('digest', { length: 71 }).notNull(),
  kind: varchar('kind', { length: 8 }).notNull(),
  status: varchar('status', { length: 16 }).notNull().default('pending'),
  attempts: smallint('attempts').notNull().default(0),
  leaseToken: uuid('lease_token'),
  leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
  failure: jsonb<JobFailure>('failure'),
  build: varchar('build', { length: 64 }),
  isLowPriority: boolean('is_low_priority').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
})

export const extracts = replaysSchema.table('extracts', {
  digest: varchar('digest', { length: 71 }).primaryKey(),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  build: varchar('build', { length: 64 }),
  patch: varchar('patch', { length: 16 }),
  lineKey: varchar('line_key', { length: 200 }),
  isReliable: boolean('is_reliable'),
  completedAt: timestamp('completed_at', { withTimezone: true }),
})

export const matches = replaysSchema.table('matches', {
  id: uuid('id').primaryKey().defaultRandom(),
  digest: varchar('digest', { length: 71 }).notNull(),
  candidateKey: varchar('candidate_key', { length: 128 }).notNull(),
  mergedInto: uuid('merged_into'),
  patch: varchar('patch', { length: 16 }).notNull(),
  format: smallint('format').notNull(),
  build: varchar('build', { length: 64 }).notNull(),
  mapId: integer('map_id').notNull(),
  mapName: varchar('map_name', { length: 64 }).notNull(),
  modeName: varchar('mode_name', { length: 32 }).notNull(),
  queue: varchar('queue', { length: 16 }),
  isRanked: boolean('is_ranked').notNull(),
  isCustom: boolean('is_custom').notNull(),
  hasTeams: boolean('has_teams').notNull(),
  hasTeamDamage: boolean('has_team_damage').notNull(),
  stocks: smallint('stocks'),
  durationMs: integer('duration_ms').notNull(),
  winnerTeam: smallint('winner_team'),
  isReliable: boolean('is_reliable').notNull(),
  failedChecks: jsonb<string[]>('failed_checks').notNull(),
  unchecked: jsonb<string[]>('unchecked').notNull(),
  timelineKey: varchar('timeline_key', { length: 200 }),
  hasTimeline: boolean('has_timeline').notNull().default(true),
  // the earliest time its uploads say that can be right; null when none does
  playedAt: timestamp('played_at', { withTimezone: true }),
  // what the lists sort by: when it was played, or the latest it can have been
  listedAt: timestamp('listed_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  parsedAt: timestamp('parsed_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  // until when it keeps its line without being opened, unless somebody uploaded it
  keptUntil: timestamp('kept_until', { withTimezone: true }).notNull(),
  // the insights of a match that gave up its line; null while it has one
  insightsKey: varchar('insights_key', { length: 200 }),
  artState: varchar('art_state', { length: 8 }).notNull().default('none'),
  artManifestKey: varchar('art_manifest_key', { length: 200 }),
  artFormat: smallint('art_format'),
  artFailure: jsonb<ArtFailure>('art_failure'),
  // 1v1, 2v2, ffa or other; null until it is counted
  listQueue: varchar('list_queue', { length: 5 }),
  // the line its players' best strings were worked out from; any other than timelineKey means they are still to be
  bestStringTimelineKey: varchar('best_string_timeline_key', { length: 200 }),
  // when the upkeep last tried; null when it hasn't since the match was parsed
  bestStringTriedAt: timestamp('best_string_tried_at', { withTimezone: true }),
})

export const matchPlayers = replaysSchema.table(
  'match_players',
  {
    matchId: uuid('match_id').notNull(),
    slot: smallint('slot').notNull(),
    brawlhallaId: bigint('brawlhalla_id', { mode: 'number' }).notNull(),
    name: varchar('name', { length: 64 }).notNull(),
    team: smallint('team').notNull(),
    legendId: integer('legend_id').notNull(),
    legendName: varchar('legend_name', { length: 64 }).notNull(),
    damageDealt: doublePrecision('damage_dealt').notNull(),
    damageTaken: doublePrecision('damage_taken').notNull(),
    kos: smallint('kos').notNull(),
    deaths: smallint('deaths').notNull(),
    suicides: smallint('suicides').notNull(),
    teamKos: smallint('team_kos').notNull(),
    clashes: smallint('clashes').notNull(),
    dodges: smallint('dodges').notNull(),
    airDodges: smallint('air_dodges').notNull(),
    jumps: smallint('jumps').notNull(),
    airJumps: smallint('air_jumps').notNull(),
    dashes: smallint('dashes').notNull(),
    dashJumps: smallint('dash_jumps').notNull(),
    timeInAirMs: integer('time_in_air_ms').notNull(),
    timeOnGroundMs: integer('time_on_ground_ms').notNull(),
    timeOnWallMs: integer('time_on_wall_ms').notNull(),
    // null for a stock match: only a timed match's stats dump has a score
    score: integer('score'),
    weapons: jsonb<WeaponStats>('weapons').notNull(),
    // null until it is worked out; json's own null for a player who landed none
    bestString: jsonb<MatchStringContract | null>('best_string'),
  },
  (table) => [primaryKey({ columns: [table.matchId, table.slot] })],
)

export const matchUploads = replaysSchema.table(
  'match_uploads',
  {
    matchId: uuid('match_id').notNull(),
    uploadId: uuid('upload_id').notNull(),
  },
  (table) => [primaryKey({ columns: [table.matchId, table.uploadId] })],
)

export const workerReports = replaysSchema.table('worker_reports', {
  patch: varchar('patch', { length: 16 }).primaryKey(),
  firstReportedAt: timestamp('first_reported_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  lastReportedAt: timestamp('last_reported_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
})

export const patchReleases = replaysSchema.table('patch_releases', {
  patch: varchar('patch', { length: 16 }).primaryKey(),
  earliestOn: date('earliest_on').notNull(),
  latestOn: date('latest_on').notNull(),
})

export const builds = replaysSchema.table('builds', {
  build: varchar('build', { length: 64 }).primaryKey(),
  firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
})

export const maintenance = replaysSchema.table('maintenance', {
  name: varchar('name', { length: 32 }).primaryKey(),
  lastRunAt: timestamp('last_run_at', { withTimezone: true }).notNull(),
})

export const artJobs = replaysSchema.table('art_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: varchar('kind', { length: 8 }).notNull(),
  matchId: uuid('match_id'),
  patch: varchar('patch', { length: 16 }).notNull(),
  status: varchar('status', { length: 16 }).notNull().default('pending'),
  attempts: smallint('attempts').notNull().default(0),
  leaseToken: uuid('lease_token'),
  leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
  timelineKey: varchar('timeline_key', { length: 200 }),
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
  failure: jsonb<ArtFailure>('failure'),
  isLowPriority: boolean('is_low_priority').notNull().default(false),
  isPublic: boolean('is_public').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  waitUntil: timestamp('wait_until', { withTimezone: true }),
})

export const artFiles = replaysSchema.table('art_files', {
  path: varchar('path', { length: 80 }).primaryKey(),
  bytes: integer('bytes').notNull(),
  state: varchar('state', { length: 9 }).notNull(),
  jobId: uuid('job_id'),
  leaseToken: uuid('lease_token'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
})

export const mapFiles = replaysSchema.table(
  'map_files',
  {
    patch: varchar('patch', { length: 16 }).notNull(),
    mapId: integer('map_id').notNull(),
    path: varchar('path', { length: 80 }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.patch, table.mapId] })],
)

export const artFormats = replaysSchema.table('art_formats', {
  format: smallint('format').primaryKey(),
  firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
})

export const setIndexes = replaysSchema.table('set_indexes', {
  patch: varchar('patch', { length: 16 }).primaryKey(),
  path: varchar('path', { length: 80 }).notNull(),
  format: smallint('format').notNull(),
  isUsed: boolean('is_used').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
})
