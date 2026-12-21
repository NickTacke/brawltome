import { rankedRegions } from '@brawltome/game-data/ranked'
import { z } from './zod'

const share = z.number().min(0).max(1)

// every region with enough players to stand on its own, and all regions together
const legendScopes = ['all', ...rankedRegions] as const

const legendPicksSchema = z
  .object({
    scope: z.enum(legendScopes),
    // the average player's share of games on the legend, so somebody who plays a lot doesn't count for more
    share,
    // the same last season, null when too few players were collected then
    lastShare: share.nullable(),
    // a smaller change than this can be chance
    changeMargin: z.number().nonnegative().nullable(),
  })
  .strict()

const seasonLegendSchema = z
  .object({
    legendNameKey: z.string().min(1),
    name: z.string().min(1),
    weapons: z.tuple([z.string().min(1), z.string().min(1)]),
    // the players who picked it, so nobody reads much into a handful of them
    players: z.int().positive(),
    games: z.int().positive(),
    winRate: share,
    // how far that is above what the same players win over all their games
    winEdge: z.number().min(-1).max(1),
    winEdgeMargin: z.number().nonnegative(),
    picks: z.array(legendPicksSchema),
  })
  .strict()

// null until a season start has been seen. early in a season there are no legends until enough players were collected
export const seasonLegendsSchema = z
  .object({
    season: z.int().positive(),
    startsAt: z.iso.datetime(),
    ratingFloor: z.int().positive(),
    gamesFloor: z.int().positive(),
    scopes: z.array(z.object({ scope: z.enum(legendScopes), players: z.int().nonnegative() }).strict()),
    legends: z.array(seasonLegendSchema),
  })
  .strict()
  .nullable()

export type LegendScopeContract = (typeof legendScopes)[number]
export type SeasonLegendContract = z.infer<typeof seasonLegendSchema>
export type SeasonLegendsContract = z.infer<typeof seasonLegendsSchema>
