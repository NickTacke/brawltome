import { legendSlug } from '@brawltome/game-data/reference-data'
import { ladderModes } from './ladder'
import { brawlhallaIdSchema } from './player-reference'
import { z } from './zod'

// what the public api says about players. a field is only ever added, never removed or changed, so no answer here is
// strict

export const MAX_PLAYERS_PER_REQUEST = 100
export const MAX_FOUND_PLAYERS = 20

// the first season we know the start of
export const FIRST_HISTORY_SEASON = 40

const exampleId = 58_996_266

const timeSchema = z.iso.datetime()
const seasonSchema = z.int().positive()

export const namedPlayerSchema = z.object({
  brawlhallaId: brawlhallaIdSchema,
  name: z.string().nullable().describe('Null for a player we only know by id'),
})

export const legendReferenceSchema = z.object({
  id: z.int().positive(),
  name: z.string().describe('Like `Wu Shang`'),
})

export const mainLegendSchema = legendReferenceSchema
  .nullable()
  .describe('The legend they play most, in ranked if we know it')

const numbersSchema = z.object({
  rating: z.int(),
  peakRating: z.int().describe('Their highest rating of that season'),
  tier: z.string().nullable().describe('Like `Valhallan`, `Diamond` or `Gold 3`'),
  wins: z.int().nonnegative(),
  games: z.int().nonnegative(),
})

const standingSchema = z
  .object({
    season: seasonSchema.describe('The season these numbers are from'),
    region: z.string().describe('Like `EU` or `US-E`'),
  })
  .extend(numbersSchema.shape)
  .extend({ seenAt: timeSchema.describe('When we saw these numbers') })

const rankSchema = z.object({
  region: z.int().positive().nullable().describe('In their region'),
  global: z.int().positive().nullable().describe('Over all regions. Null past 1,000'),
})

export const playerSchema = namedPlayerSchema.extend({
  otherNames: z.array(z.string()).describe('Names they had before'),
  mainLegend: mainLegendSchema,
  ranked: z.object({
    oneVsOne: standingSchema
      .extend({
        rank: rankSchema
          .nullable()
          .describe("Null outside about the top 1,000 of a region, and on an earlier season's standing"),
      })
      .nullable(),
    twoVsTwo: z
      .array(z.object({ partner: namedPlayerSchema }).extend(standingSchema.shape))
      .describe('Their teams of the last season they played 2v2 in, best rating first'),
    soloTwoVsTwo: standingSchema.nullable().describe('2v2 queued alone'),
  }),
})

const currentSeasonSchema = seasonSchema.describe('The season running now')

export const playerAnswerSchema = z
  .object({ season: currentSeasonSchema, player: playerSchema })
  .meta({ id: 'PlayerAnswer' })

export const playersAnswerSchema = z
  .object({ season: currentSeasonSchema, players: z.array(playerSchema) })
  .meta({ id: 'PlayersAnswer' })

export const playerSearchAnswerSchema = z
  .object({
    season: currentSeasonSchema,
    players: z
      .array(
        playerSchema.extend({
          matchedName: z.string().nullable().describe('The old name that matched. Null when their name or id did'),
        }),
      )
      .max(MAX_FOUND_PLAYERS),
  })
  .meta({ id: 'PlayerSearchAnswer' })

const historyPointSchema = z
  .object({
    at: timeSchema.describe('When we saw the change'),
    region: z.string().nullable().describe('Null when we saw the change on their profile and not on the ladder'),
  })
  .extend(numbersSchema.shape)

const sessionSchema = z.object({
  startedAt: timeSchema.describe('The first change we saw, not the first game'),
  endedAt: timeSchema.describe('The last change we saw'),
  games: z.int().positive(),
  wins: z.int(),
  ratingChange: z.int(),
})

const ladderHistorySchema = z.object({
  mode: z.enum(ladderModes),
  partner: namedPlayerSchema.nullable().describe('The other player of a `2v2` team'),
  before: historyPointSchema.nullable().describe('The last point of the season before `since`'),
  points: z.array(historyPointSchema).describe('Oldest first. Empty when nothing changed after `since`'),
  sessions: z.array(sessionSchema).nullable().describe('Oldest first. Null in the 2v2 modes'),
})

export const playerHistorySchema = z
  .object({
    season: seasonSchema,
    ladders: z
      .array(ladderHistorySchema)
      .describe('`1v1`, each of their `2v2` teams and `solo2v2`. The 2v2 ones from 10 games on'),
  })
  .meta({ id: 'PlayerHistory' })

const askedIdSchema = brawlhallaIdSchema.describe('Brawlhalla id').meta({ examples: [exampleId] })

export const playerInputSchema = z.object({ id: askedIdSchema })

// a repeated id counts once, so it doesn't use up a place either
const askedIdsSchema = z
  .string()
  .regex(/^ *\d+ *(, *\d+ *)*$/)
  .transform((ids) => [...new Set(ids.split(',').map(Number))])
  .pipe(z.array(brawlhallaIdSchema).min(1).max(MAX_PLAYERS_PER_REQUEST))
  .describe('1 to 100 Brawlhalla ids, with commas between them')
  .meta({ examples: [`${exampleId},2752696`] })

export const playersInputSchema = z.object({ ids: askedIdsSchema })

export const playerSearchInputSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .describe('A name, an old name or a Brawlhalla id, from 2 characters')
    .meta({ examples: ['spung'] }),
})

export const playerHistoryInputSchema = z.object({
  id: askedIdSchema,
  season: z.int().min(FIRST_HISTORY_SEASON).optional().describe('40 or later. The season running now when left out'),
  since: z.iso
    .datetime({ offset: true })
    .optional()
    .describe('Only points from this time on')
    .meta({ examples: ['2026-12-23T20:15:00Z'] }),
  mode: z.enum(ladderModes).optional().describe('Only the ladders of this mode'),
})

export type PlayerContract = z.infer<typeof playerSchema>
export type PlayerAnswerContract = z.infer<typeof playerAnswerSchema>
export type PlayersAnswerContract = z.infer<typeof playersAnswerSchema>
export type PlayerSearchAnswerContract = z.infer<typeof playerSearchAnswerSchema>
export type PlayerHistoryContract = z.infer<typeof playerHistorySchema>

// the key our legend pictures go by, for clients that can't depend on the game data package themselves
export function mainLegendKey({ mainLegend }: Pick<PlayerContract, 'mainLegend'>): string | null {
  return mainLegend && legendSlug(mainLegend.id, mainLegend.name)
}
