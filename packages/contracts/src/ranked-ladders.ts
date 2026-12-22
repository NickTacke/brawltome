import { rankedRegions } from '@brawltome/game-data/ranked'
import { z } from './zod'

export const ladderModes = ['1v1', '2v2', 'solo2v2'] as const
export type LadderModeContract = (typeof ladderModes)[number]

// one entry per step, from the lowest rating up. the first also holds everyone below it, and the last everyone above
const stepTotals = z.array(z.int().nonnegative()).min(1)

const rankedLadderSchema = z
  .object({
    mode: z.enum(ladderModes),
    region: z.enum(rankedRegions),
    // teams on the 2v2 ladder
    players: stepTotals,
    games: stepTotals,
    wins: stepTotals,
  })
  .strict()

// null until a season start has been seen in the rating history
export const rankedLaddersSchema = z
  .object({
    season: z.int().positive(),
    startsAt: z.iso.datetime(),
    lowestRating: z.int().nonnegative(),
    ratingStep: z.int().positive(),
    ladders: z.array(rankedLadderSchema),
  })
  .strict()
  .nullable()

export type RankedLadderContract = z.infer<typeof rankedLadderSchema>
export type RankedLaddersContract = z.infer<typeof rankedLaddersSchema>
