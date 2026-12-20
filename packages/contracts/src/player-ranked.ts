import { brawlhallaIdSchema } from './player-reference'
import { z } from './zod'

const int32 = z.int().min(0).max(2_147_483_647).meta({ format: 'int32' })
const signedInt32 = z.int().min(-2_147_483_647).max(2_147_483_647).meta({ format: 'int32' })
const positiveInt32 = int32.min(1)

const utcDateTime = z.iso
  .datetime({ offset: false })
  .regex(/Z$/, 'date-time must use the UTC Z suffix')
  .meta({ format: 'date-time' })

const visibleText = z
  .string()
  .min(1)
  .refine((value) => /[^\p{Separator}\p{Format}]/u.test(value))

const rankedValuesSchema = z
  .object({
    rating: int32,
    peakRating: int32,
    tier: visibleText,
    wins: int32,
    games: int32,
  })
  .strict()

const oneVsOneSchema = rankedValuesSchema
  .extend({
    region: visibleText.nullable(),
    globalRank: positiveInt32.nullable(),
    regionRank: positiveInt32.nullable(),
  })
  .strict()

const rankedLegendSchema = rankedValuesSchema
  .extend({
    legendId: positiveInt32,
    legendNameKey: visibleText,
  })
  .strict()

const mainLegendSchema = z
  .object({
    legendId: positiveInt32,
    legendNameKey: visibleText,
    source: z.enum(['current-season', 'career']),
  })
  .strict()

const fixedTeamSchema = rankedValuesSchema
  .extend({
    brawlhallaIdOne: brawlhallaIdSchema,
    brawlhallaIdTwo: brawlhallaIdSchema,
    teamName: z.string(),
    region: visibleText,
    globalRank: positiveInt32.nullable(),
  })
  .strict()

const soloQueueSchema = rankedValuesSchema
  .extend({
    secondPlayerId: z.int().min(0).max(0).meta({ format: 'int32' }),
    teamName: z.string(),
    region: visibleText,
    globalRank: positiveInt32.nullable(),
  })
  .strict()

const ratingHistorySchema = rankedValuesSchema
  .extend({
    tier: visibleText.nullable(),
    source: z.enum(['v0-player-snapshot', 'legacy-v2']),
    recordedAt: utcDateTime,
  })
  .strict()

const observedRatingDirectionSchema = z
  .object({
    direction: z.enum(['up', 'down', 'unchanged']),
    ratingChange: signedInt32,
    observationCount: z.int().min(2).max(365).meta({ format: 'int32' }),
    fromObservedAt: utcDateTime,
    toObservedAt: utcDateTime,
  })
  .strict()
  .superRefine((value, context) => {
    const expectedDirection = value.ratingChange > 0 ? 'up' : value.ratingChange < 0 ? 'down' : 'unchanged'

    if (value.direction !== expectedDirection) {
      context.addIssue({ code: 'custom', message: 'direction must match ratingChange', path: ['direction'] })
    }

    if (Date.parse(value.fromObservedAt) > Date.parse(value.toObservedAt)) {
      context.addIssue({ code: 'custom', message: 'observation coverage must be chronological' })
    }
  })

const sparsePulseSchema = z
  .object({
    checkedAt: utcDateTime,
    lastSuccessAt: utcDateTime.nullable(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.lastSuccessAt && Date.parse(value.lastSuccessAt) > Date.parse(value.checkedAt)) {
      context.addIssue({ code: 'custom', message: 'pulse success cannot be later than its latest check' })
    }
  })

const playerRankedSnapshotSchema = z
  .object({
    oneVsOne: oneVsOneSchema,
    rankedLegends: z.array(rankedLegendSchema),
    mainLegend: mainLegendSchema.nullable(),
    fixedTeams: z.array(fixedTeamSchema),
    soloQueue: z.array(soloQueueSchema),
    ratingHistory: z.array(ratingHistorySchema).max(365),
    observedRatingDirection: observedRatingDirectionSchema.nullable(),
  })
  .strict()
  .superRefine((snapshot, context) => {
    const direction = snapshot.observedRatingDirection

    if (!direction) {
      return
    }

    const observationTimes = new Set(snapshot.ratingHistory.map((point) => point.recordedAt))

    if (
      direction.observationCount > snapshot.ratingHistory.length ||
      !observationTimes.has(direction.fromObservedAt) ||
      !observationTimes.has(direction.toObservedAt)
    ) {
      context.addIssue({ code: 'custom', message: 'direction coverage must come from published rating history' })
    }
  })
  .meta({ id: 'PlayerRankedSnapshot' })

export const playerRankedProfileSchema = z
  .object({
    brawlhallaId: brawlhallaIdSchema,
    checkedAt: utcDateTime,
    lastSuccessAt: utcDateTime.nullable(),
    freshness: z.enum(['fresh', 'stale', 'unavailable']),
    freshForSeconds: z.int().min(3_600).max(3_600).meta({ format: 'int32' }),
    sparsePulse: sparsePulseSchema.nullable(),
    snapshot: playerRankedSnapshotSchema.nullable(),
  })
  .strict()
  .superRefine((profile, context) => {
    const unavailable =
      profile.lastSuccessAt === null && profile.freshness === 'unavailable' && profile.snapshot === null

    const available = profile.lastSuccessAt !== null && profile.freshness !== 'unavailable' && profile.snapshot !== null

    if (!unavailable && !available) {
      context.addIssue({ code: 'custom', message: 'ranked availability fields are inconsistent' })
    }

    if (profile.sparsePulse && !available) {
      context.addIssue({ code: 'custom', message: 'sparse pulse evidence requires canonical ranked state' })
    }
  })
  .meta({ id: 'PlayerRankedProfile' })

export const nullablePlayerRankedProfileSchema = playerRankedProfileSchema.nullable()

export const playerValhallanEvidenceSchema = z
  .object({
    oneVsOne: z.boolean(),
    fixedTwoVsTwoTeams: z.array(
      z.object({ brawlhallaIdOne: brawlhallaIdSchema, brawlhallaIdTwo: brawlhallaIdSchema }).strict(),
    ),
    soloTwoVsTwo: z.boolean(),
  })
  .strict()

export const nullablePlayerValhallanEvidenceSchema = playerValhallanEvidenceSchema.nullable()
export type PlayerValhallanEvidenceContract = z.infer<typeof playerValhallanEvidenceSchema>
export type PlayerRankedProfileContract = z.infer<typeof playerRankedProfileSchema>

export function parsePlayerRankedProfileOutput(value: unknown): PlayerRankedProfileContract | null {
  return nullablePlayerRankedProfileSchema.parse(value)
}

// The latest 1v1 standing seen on the V1 leaderboard: shown for players whose profile has no V0 ranked snapshot yet.
// Kept apart from PlayerRankedProfile, which the desktop overlay deserializes strictly.
const leaderboardStandingSchema = z
  .object({
    brawlhallaId: brawlhallaIdSchema,
    region: visibleText,
    rating: int32,
    peakRating: int32,
    tier: visibleText.nullable(),
    wins: int32,
    games: int32,
    observedAt: utcDateTime,
  })
  .strict()

export const nullableLeaderboardStandingSchema = leaderboardStandingSchema.nullable()

export const playerRankedSummariesInputSchema = z.object({ ids: z.array(brawlhallaIdSchema).min(1).max(250) }).strict()

const playerRankedSummarySchema = z
  .object({
    brawlhallaId: brawlhallaIdSchema,
    rating: positiveInt32.nullable(),
    wins: int32,
    games: int32,
    // not visibleText: the column has no format check, and one odd stored key must not fail a whole guild's read
    mainLegend: z.string().nullable(),
    updatedAt: utcDateTime.nullable(),
  })
  .strict()

export const playerRankedSummariesSchema = z.array(playerRankedSummarySchema)
export type PlayerRankedSummaryContract = z.infer<typeof playerRankedSummarySchema>
