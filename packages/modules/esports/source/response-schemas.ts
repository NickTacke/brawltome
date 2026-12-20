import { z } from 'zod'

// the brawltools v2 answers, checked for the fields the esports jobs read. every object is loose: a field we don't
// read passes through, so a new one breaks nothing and what is stored stays as brawltools sent it

const playerSchema = z.looseObject({
  playerId: z.number().int().positive(),
  name: z.string(),
})

const tournamentSchema = z.looseObject({
  id: z.string(),
  tournamentName: z.string(),
  isOfficial: z.boolean(),
  isOnline: z.boolean(),
  startTime: z.number(),
})

// a finish below 1 passes here; saveRefresh leaves those rows out
const placementSchema = z.looseObject({
  placement: z.number().int(),
  tournament: tournamentSchema,
})

// a mode without a power ranking comes back as rank 0 and an empty region. earnings can have cents
const powerRankingSchema = z.looseObject({
  earnings: z.number(),
  pr: z.looseObject({
    top8: z.number(),
    gold: z.number(),
    silver: z.number(),
    bronze: z.number(),
    powerRanking: z.number(),
    region: z.string(),
  }),
})

// brawltools ties an opponent to its start.gg and other ids too; the brawlhalla id is null or 0 when it has none
const opponentSchema = z.looseObject({
  brawlhallaId: z.number().nullable(),
  name: z.string(),
})

// the player's side comes first in scores and legends. a side that didn't show has a score below zero
const matchSchema = z.looseObject({
  matchId: z.string(),
  scores: z.tuple([z.number(), z.number()]),
  legends: z.array(z.array(z.string())),
  opponent: z.array(opponentSchema),
  startTime: z.number().nullish(),
})

const legendCountSchema = z.looseObject({
  name: z.string(),
  count: z.number(),
})

export const playerResponseSchema = z.looseObject({ player: playerSchema })
export const powerRankingResponseSchema = powerRankingSchema
export const placementsResponseSchema = z.looseObject({ playerPlacements: z.array(placementSchema) })
export const matchesResponseSchema = z.looseObject({ playerMatches: z.array(matchSchema) })
export const eventLegendsResponseSchema = z.looseObject({ legends: z.array(legendCountSchema) })

export type RawPlayer = z.infer<typeof playerSchema>
export type RawPlacement = z.infer<typeof placementSchema>
export type RawPr = z.infer<typeof powerRankingSchema>
export type RawOpponent = z.infer<typeof opponentSchema>
export type RawMatch = z.infer<typeof matchSchema>
export type RawLegendCount = z.infer<typeof legendCountSchema>
