import { rankedRegions } from '@brawltome/game-data/ranked'
import { z } from './zod'

const share = z.number().min(0).max(1)

// every region with enough players to stand on its own, and all regions together
const scope = z.enum(['all', ...rankedRegions])

const pickedLegendSchema = z
  .object({
    legendNameKey: z.string().min(1),
    weapons: z.tuple([z.string().min(1), z.string().min(1)]),
    // the players who picked it, so nobody reads much into a handful of them
    players: z.int().positive(),
    games: z.int().positive(),
    winRate: share,
    // how far that is above what the same players win over all their games
    winEdge: z.number().min(-1).max(1),
    winEdgeMargin: z.number().nonnegative(),
    // the average player's share of games on the legend, so somebody who plays a lot doesn't count for more
    picks: z.array(z.object({ scope, share }).strict()),
    // that share among the players known from both seasons, last season and now. a smaller change than the margin can
    // be chance
    changes: z.array(z.object({ scope, from: share, to: share, margin: z.number().nonnegative() }).strict()),
  })
  .strict()

// null until a season start has been seen. early in a season there are no legends until enough players were collected
export const legendPicksSchema = z
  .object({
    season: z.int().positive(),
    startsAt: z.iso.datetime(),
    ratingFloor: z.int().positive(),
    gamesFloor: z.int().positive(),
    // the players counted, and how many there are on the ladder. the two are read at other times, so somebody counted
    // can still be under the floor there
    scopes: z.array(z.object({ scope, players: z.int().nonnegative(), ladderPlayers: z.int().nonnegative() }).strict()),
    // the players known from both seasons, empty while there are too few to tell a change from
    changeScopes: z.array(z.object({ scope, players: z.int().positive() }).strict()),
    legends: z.array(pickedLegendSchema),
  })
  .strict()
  .nullable()

export type PickedLegendContract = z.infer<typeof pickedLegendSchema>
export type LegendPicksContract = z.infer<typeof legendPicksSchema>
