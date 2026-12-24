import { rankedRegions } from '@brawltome/game-data/ranked'
import { boardFindTextSchema } from './board-find'
import { everyRegion } from './ladder'
import { legendReferenceSchema, namedPlayerSchema } from './players'
import { z } from './zod'

// what the public api says about the best players of a legend. like in players.ts a field is only ever added, so
// nothing is strict

export const legendPlayersPageSize = 50
export const lastLegendPlayersPage = 500

const countSchema = z.int().nonnegative()
const timeSchema = z.iso.datetime()

const legendPlayerSchema = z.object({
  place: z.int().positive().describe('On this board, so in the region you asked for'),
  player: namedPlayerSchema.extend({
    mainLegend: legendReferenceSchema.nullable().describe('The legend they play most in 1v1 this season'),
    guild: z
      .object({ id: z.int().positive(), name: z.string() })
      .nullable()
      .describe('The guild they were in when we last looked'),
  }),
  region: z.string().describe('Where they play 1v1, like `EU` or `US-E`'),
  rating: z.int().describe('On this legend. It is almost never above their own'),
  peakRating: z.int().describe('Their highest rating on this legend this season'),
  wins: countSchema.describe('On this legend this season'),
  games: countSchema.describe('On this legend this season'),
  oneVsOne: z
    .object({
      rating: z.int().describe('From the same look as the one on the legend'),
      tier: z
        .string()
        .nullable()
        .describe(
          'Their tier now, like `Valhallan`, `Diamond` or `Platinum 3`. Null when they are not on the ladder this season',
        ),
    })
    .describe('Their own 1v1 standing, over all their legends'),
  seenAt: timeSchema.describe('When we saw both ratings'),
})

export const legendPlayersAnswerSchema = z
  .object({
    season: z.int().positive().describe('The season running now'),
    seasonStartedAt: timeSchema.describe('When that season started'),
    legend: legendReferenceSchema,
    region: z.string().describe('The region you asked for, or `all`'),
    players: countSchema.describe('How many are on this board'),
    page: z.int().positive(),
    pages: countSchema.describe('How many pages this board has'),
    standings: z.array(legendPlayerSchema).describe('Best first, 50 to a page. Empty past the last page'),
  })
  .meta({ id: 'LegendPlayersAnswer' })

export const legendPlayersInputSchema = z.object({
  legend: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .describe('The name of a legend, like `ada` or `Wu Shang`, or its id')
    .meta({ examples: ['ada'] }),
  region: z
    .enum([everyRegion, ...rankedRegions])
    .optional()
    .describe('One region. All of them together when left out')
    .meta({ examples: ['EU'] }),
  page: z.int().min(1).max(lastLegendPlayersPage).optional().describe('From 1, which it is when left out'),
})

export const legendPlayersFindCount = 7

// the search on our own page, so it is not part of the public api
export const legendPlayersFindInputSchema = legendPlayersInputSchema
  .pick({ legend: true, region: true })
  .extend({ text: boardFindTextSchema })

export const legendPlayersFindSchema = z.array(legendPlayerSchema).max(legendPlayersFindCount)

export type LegendPlayersContract = z.infer<typeof legendPlayersAnswerSchema>
export type LegendPlayerContract = LegendPlayersContract['standings'][number]
