import { rankedRegions } from '@brawltome/game-data/ranked'
import { z } from './zod'

export const ladderModes = ['1v1', '2v2', 'solo2v2'] as const
export type LadderModeContract = (typeof ladderModes)[number]

// what the public api says about a whole ladder. like in players.ts a field is only ever added, so nothing is strict

// every region together, for a share of all players
export const everyRegion = 'all'

const countSchema = z.int().nonnegative()

const ladderStepSchema = z.object({
  rating: z.int().describe('The lowest rating of this step. A step is 10 Elo'),
  players: countSchema.describe('How many stand on it. Teams in `2v2`'),
  games: countSchema.describe('Their games this season'),
  wins: countSchema,
  topPercent: z.number().describe('The share of the ladder at this rating or higher, so `10` is the top 10%'),
})

const regionLadderSchema = z.object({
  region: z.string().describe('Like `EU` or `US-E`, or `all`'),
  players: countSchema.describe('Everyone on the ladder. Teams in `2v2`'),
  steps: z
    .array(ladderStepSchema)
    .describe('From the lowest rating somebody has to the highest, without gaps. Empty while nobody is on it'),
})

export const ladderAnswerSchema = z
  .object({
    season: z.int().positive().describe('The season running now'),
    seasonStartedAt: z.iso.datetime().describe('When that season started'),
    countedAt: z.iso.datetime().describe('When we counted, which is at most every 15 minutes'),
    mode: z.enum(ladderModes),
    ladders: z.array(regionLadderSchema).describe('One for each region, or only the one you asked for'),
  })
  .meta({ id: 'LadderAnswer' })

export const ladderInputSchema = z.object({
  mode: z
    .enum(ladderModes)
    .describe('`solo2v2` is 2v2 queued alone')
    .meta({ examples: ['1v1'] }),
  region: z
    .enum([...rankedRegions, everyRegion])
    .optional()
    .describe('One region, or `all` for every region together. Each region on its own when left out')
    .meta({ examples: ['EU'] }),
})

export type LadderAnswerContract = z.infer<typeof ladderAnswerSchema>
export type RegionLadderContract = LadderAnswerContract['ladders'][number]
