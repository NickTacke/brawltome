import { rankedModes, rankedRegions } from '@brawltome/game-data/ranked'
import { brawlhallaIdSchema } from './player-reference'
import { z } from './zod'

export const leaderboardRegions = rankedRegions
export const leaderboardScopes = ['all', ...leaderboardRegions] as const
export const leaderboardModes = rankedModes

export const leaderboardRegionSchema = z.enum(leaderboardRegions)
export const leaderboardScopeSchema = z.enum(leaderboardScopes)
export const leaderboardModeSchema = z.enum(leaderboardModes)

const utcDateTimeSchema = z.iso
  .datetime({ offset: false })
  .regex(/Z$/, 'date-time must use the UTC Z suffix')
  .meta({ format: 'date-time' })

const positiveInt32 = z.int().positive().max(2_147_483_647).meta({ format: 'int32' })
const nonnegativeInt32 = z.int().min(0).max(2_147_483_647).meta({ format: 'int32' })
const signedInt32 = z.int().min(-2_147_483_648).max(2_147_483_647).meta({ format: 'int32' })

const playerNameSchema = z
  .string()
  .refine((name) => [...name].length <= 256, 'Player name must contain at most 256 Unicode characters')
  .refine((name) => /[^\p{Separator}\p{Format}]/u.test(name), 'Player name must contain a visible character')

const contestantGuildSchema = z.object({ id: positiveInt32, name: z.string().min(1) }).strict()

const contestantSchema = z
  .object({
    brawlhallaId: positiveInt32,
    name: playerNameSchema,
    bestLegendNameKey: z.string().min(1).nullable().optional(),
    guild: contestantGuildSchema.nullable().optional(),
  })
  .strict()

const oneVsOneIdentitySchema = z.object({ type: z.literal('one-vs-one-player'), player: contestantSchema }).strict()

const fixedTwoVsTwoIdentitySchema = z
  .object({
    type: z.literal('fixed-two-vs-two-team'),
    players: z.tuple([contestantSchema, contestantSchema]),
  })
  .strict()
  .refine(
    ({ players }) =>
      players[0].brawlhallaId < players[1].brawlhallaId ||
      (players[0].brawlhallaId === players[1].brawlhallaId && players[0].name !== players[1].name),
    { message: 'fixed team participant slots must be distinct and account IDs ascending' },
  )

const soloTwoVsTwoIdentitySchema = z
  .object({ type: z.literal('solo-two-vs-two-player'), player: contestantSchema })
  .strict()

const threeVsThreeIdentitySchema = z
  .object({ type: z.literal('three-vs-three-player'), player: contestantSchema })
  .strict()

const leaderboardIdentitySchema = z.discriminatedUnion('type', [
  oneVsOneIdentitySchema,
  fixedTwoVsTwoIdentitySchema,
  soloTwoVsTwoIdentitySchema,
  threeVsThreeIdentitySchema,
])

export const leaderboardPageSize = 50
export const recentActivityPageSize = 30
export const leaderboardPageInputSchema = z
  .object({
    mode: leaderboardModeSchema,
    region: leaderboardScopeSchema,
    page: z.int().min(1).max(500),
  })
  .strict()

// since the oldest scan of the last day. placesClimbed is negative for someone who dropped
const dayChangeSchema = z
  .object({ placesClimbed: signedInt32, rating: signedInt32, wins: nonnegativeInt32, losses: nonnegativeInt32 })
  .strict()

const entryMetrics = {
  // place on the whole board by rating; a tie keeps Brawlhalla's order
  standing: positiveInt32,
  // Brawlhalla's own rank, which on regional boards doesn't always follow rating
  sourceRank: positiveInt32,
  region: leaderboardRegionSchema,
  rating: nonnegativeInt32,
  peakRating: nonnegativeInt32.nullable(),
  wins: nonnegativeInt32,
  losses: nonnegativeInt32,
  games: nonnegativeInt32,
  tier: z.string().min(1).max(100).nullable(),
  // null for someone who wasn't on the board a day ago, or whose season started again since
  dayChange: dayChangeSchema.nullable().optional(),
} as const

function entrySchema<T extends z.ZodType>(identity: T) {
  return z
    .object({ ...entryMetrics, identity })
    .strict()
    .refine(({ games, wins, losses }) => games === wins + losses, 'games must equal wins plus losses')
}

const leaderboard1v1EntrySchema = entrySchema(oneVsOneIdentitySchema)
const leaderboardFixed2v2EntrySchema = entrySchema(fixedTwoVsTwoIdentitySchema)
const leaderboardSolo2v2EntrySchema = entrySchema(soloTwoVsTwoIdentitySchema)
const leaderboard3v3EntrySchema = entrySchema(threeVsThreeIdentitySchema)

const leaderboardEntrySchema = z.union([
  leaderboard1v1EntrySchema,
  leaderboardFixed2v2EntrySchema,
  leaderboardSolo2v2EntrySchema,
  leaderboard3v3EntrySchema,
])

const officialProvenanceSchema = z
  .object({
    source: z.literal('brawlhalla-v1-ranked-leaderboard'),
    contractVersion: z.union([z.literal(1), z.literal(2)]),
    pageDepth: z.int().min(1).max(20),
  })
  .strict()

const provenanceSchema = z.union([
  officialProvenanceSchema,
  z
    .object({
      source: z.literal('v2-legacy'),
      contractVersion: z.literal(1),
      sourceChecksum: z.string().regex(/^[a-f0-9]{64}$/u),
      importedAt: utcDateTimeSchema,
      completeness: z.literal('frozen-repository-rows'),
    })
    .strict(),
])

const availableFields = {
  snapshotId: z.uuid(),
  generationId: z.uuid(),
  region: leaderboardScopeSchema,
  observedAt: utcDateTimeSchema,
  publishedAt: utcDateTimeSchema,
  expectedNextPublicationAt: utcDateTimeSchema,
  provenance: provenanceSchema,
  page: z.int().min(1).max(500),
  pageSize: z.int().min(1).max(100),
  hasMore: z.boolean(),
  totalRows: nonnegativeInt32,
  // only 2% of the board played more games than this
  highGames: nonnegativeInt32.optional(),
} as const

function availableSchema<
  const Status extends 'fresh' | 'stale',
  const Mode extends (typeof leaderboardModes)[number],
  Entry extends z.ZodType,
>(status: Status, mode: Mode, entries: Entry) {
  return z
    .object({ status: z.literal(status), mode: z.literal(mode), ...availableFields, entries: z.array(entries) })
    .strict()
}

const availableOutputSchema = z.union([
  availableSchema('fresh', '1v1', leaderboard1v1EntrySchema),
  availableSchema('stale', '1v1', leaderboard1v1EntrySchema),
  availableSchema('fresh', '2v2', leaderboardFixed2v2EntrySchema),
  availableSchema('stale', '2v2', leaderboardFixed2v2EntrySchema),
  availableSchema('fresh', 'solo2v2', leaderboardSolo2v2EntrySchema),
  availableSchema('stale', 'solo2v2', leaderboardSolo2v2EntrySchema),
  availableSchema('fresh', '3v3', leaderboard3v3EntrySchema),
  availableSchema('stale', '3v3', leaderboard3v3EntrySchema),
])

const unavailableSchema = z
  .object({
    status: z.literal('unavailable'),
    reason: z.enum(['not_yet_published', 'snapshot_not_found']),
    mode: leaderboardModeSchema,
    page: z.int().min(1).max(500),
    pageSize: z.int().min(1).max(100),
  })
  .strict()

export const leaderboardOutputSchema = z.union([availableOutputSchema, unavailableSchema])

export const leaderboardFindCount = 7
export const leaderboardFindInputSchema = leaderboardPageInputSchema
  .pick({ mode: true, region: true })
  .extend({
    text: z
      .string()
      .trim()
      .min(1)
      .max(100)
      // postgres refuses the character in any text
      .refine((text) => !text.includes('\0'), 'Must not contain a NUL character'),
  })
  .strict()

const foundRowSchema = z
  .object({
    standing: positiveInt32,
    region: leaderboardRegionSchema,
    rating: nonnegativeInt32,
    identity: leaderboardIdentitySchema,
  })
  .strict()

export const leaderboardFindOutputSchema = z.array(foundRowSchema).max(leaderboardFindCount)

const activityMetrics = {
  // place on the whole board by rating, as on the leaderboard
  standing: positiveInt32,
  region: leaderboardRegionSchema,
  rating: nonnegativeInt32,
  ratingDelta: signedInt32,
  winsDelta: nonnegativeInt32,
  lossesDelta: nonnegativeInt32,
  gamesDelta: positiveInt32,
} as const

function activityEntrySchema<T extends z.ZodType>(identity: T) {
  return z
    .object({ ...activityMetrics, identity })
    .strict()
    .refine(
      ({ gamesDelta, winsDelta, lossesDelta }) => gamesDelta === winsDelta + lossesDelta,
      'gamesDelta must equal winsDelta plus lossesDelta',
    )
}

const activity1v1EntrySchema = activityEntrySchema(oneVsOneIdentitySchema)
const activityFixed2v2EntrySchema = activityEntrySchema(fixedTwoVsTwoIdentitySchema)
const activitySolo2v2EntrySchema = activityEntrySchema(soloTwoVsTwoIdentitySchema)
const activity3v3EntrySchema = activityEntrySchema(threeVsThreeIdentitySchema)

const leaderboardRecentActivityEntrySchema = z.union([
  activity1v1EntrySchema,
  activityFixed2v2EntrySchema,
  activitySolo2v2EntrySchema,
  activity3v3EntrySchema,
])

const activityAvailableFields = {
  region: leaderboardScopeSchema,
  currentSnapshotId: z.uuid(),
  previousObservedAt: utcDateTimeSchema,
  currentObservedAt: utcDateTimeSchema,
  publishedAt: utcDateTimeSchema,
  expectedNextPublicationAt: utcDateTimeSchema,
  provenance: officialProvenanceSchema,
  page: z.int().min(1).max(500),
  pageSize: z.int().min(1).max(100),
  hasMore: z.boolean(),
  totalRows: nonnegativeInt32,
} as const

function activityAvailableSchema<
  const Status extends 'fresh' | 'stale',
  const Mode extends (typeof leaderboardModes)[number],
  Entry extends z.ZodType,
>(status: Status, mode: Mode, entries: Entry) {
  return z
    .object({ status: z.literal(status), mode: z.literal(mode), ...activityAvailableFields, entries: z.array(entries) })
    .strict()
}

const activityAvailableOutputSchema = z.union([
  activityAvailableSchema('fresh', '1v1', activity1v1EntrySchema),
  activityAvailableSchema('stale', '1v1', activity1v1EntrySchema),
  activityAvailableSchema('fresh', '2v2', activityFixed2v2EntrySchema),
  activityAvailableSchema('stale', '2v2', activityFixed2v2EntrySchema),
  activityAvailableSchema('fresh', 'solo2v2', activitySolo2v2EntrySchema),
  activityAvailableSchema('stale', 'solo2v2', activitySolo2v2EntrySchema),
  activityAvailableSchema('fresh', '3v3', activity3v3EntrySchema),
  activityAvailableSchema('stale', '3v3', activity3v3EntrySchema),
])

const activityUnavailableSchema = z
  .object({
    status: z.literal('unavailable'),
    reason: z.enum(['not_enough_history', 'scan_gap']),
    mode: leaderboardModeSchema,
    region: leaderboardScopeSchema,
    page: z.int().min(1).max(500),
    pageSize: z.int().min(1).max(100),
  })
  .strict()

export const leaderboardRecentActivityOutputSchema = z.union([activityAvailableOutputSchema, activityUnavailableSchema])

export const leaderboardRecentMoverCount = 5
export const leaderboardRecentMoversInputSchema = leaderboardPageInputSchema.pick({ mode: true, region: true })

type RatedEntrySchema = z.ZodType<{ ratingDelta: number }>

const hasRatingGain = (entry: { ratingDelta: number }) => entry.ratingDelta > 0
const hasRatingLoss = (entry: { ratingDelta: number }) => entry.ratingDelta < 0

function moverListSchema<Entry extends RatedEntrySchema>(entry: Entry) {
  return z.array(entry).max(leaderboardRecentMoverCount)
}

function moversAvailableSchema<const Mode extends (typeof leaderboardModes)[number], Entry extends RatedEntrySchema>(
  mode: Mode,
  entry: Entry,
) {
  return z
    .object({
      status: z.literal('available'),
      mode: z.literal(mode),
      region: leaderboardScopeSchema,
      currentSnapshotId: z.uuid(),
      climbers: moverListSchema(entry),
      drops: moverListSchema(entry),
      mostGames: moverListSchema(entry),
    })
    .strict()
    .refine(({ climbers }) => climbers.every(hasRatingGain), 'climbers must gain rating')
    .refine(({ drops }) => drops.every(hasRatingLoss), 'drops must lose rating')
}

const moversUnavailableSchema = activityUnavailableSchema.omit({ page: true, pageSize: true })

export const leaderboardRecentMoversOutputSchema = z.union([
  moversAvailableSchema('1v1', activity1v1EntrySchema),
  moversAvailableSchema('2v2', activityFixed2v2EntrySchema),
  moversAvailableSchema('solo2v2', activitySolo2v2EntrySchema),
  moversAvailableSchema('3v3', activity3v3EntrySchema),
  moversUnavailableSchema,
])

// always the global board, plus the board of region when one is given
export const playerBoardRanksInputSchema = z
  .object({ id: brawlhallaIdSchema, region: leaderboardRegionSchema.optional() })
  .strict()

// a rank is null when the player is not on that board, or when the board can't vouch for the place
export const playerBoardRanksSchema = z
  .object({ globalRank: positiveInt32.nullable(), regionRank: positiveInt32.nullable() })
  .strict()

export type LeaderboardIdentity = z.infer<typeof leaderboardIdentitySchema>
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>
export type LeaderboardDayChange = z.infer<typeof dayChangeSchema>
export type LeaderboardFindOutput = z.infer<typeof leaderboardFindOutputSchema>
export type LeaderboardOutput = z.infer<typeof leaderboardOutputSchema>
export type LeaderboardRecentActivityEntry = z.infer<typeof leaderboardRecentActivityEntrySchema>
export type LeaderboardRecentActivityOutput = z.infer<typeof leaderboardRecentActivityOutputSchema>
export type LeaderboardRecentMoversOutput = z.infer<typeof leaderboardRecentMoversOutputSchema>
export type PlayerBoardRanksContract = z.infer<typeof playerBoardRanksSchema>

export function parseLeaderboardOutput(value: unknown): LeaderboardOutput {
  return leaderboardOutputSchema.parse(value)
}

export function parseLeaderboardRecentActivityOutput(value: unknown): LeaderboardRecentActivityOutput {
  return leaderboardRecentActivityOutputSchema.parse(value)
}
