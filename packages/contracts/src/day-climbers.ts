import { rankedRegions } from '@brawltome/game-data/ranked'
import { z } from './zod'

const dayClimberSchema = z
  .object({
    brawlhallaId: z.int().positive(),
    name: z.string().min(1),
    bestLegendNameKey: z.string().min(1).nullable(),
    fromRating: z.int().nonnegative(),
    toRating: z.int().nonnegative(),
    // places on the region's own board
    fromPlace: z.int().positive(),
    toPlace: z.int().positive(),
  })
  .strict()

// the two scans a region's climbers were read from, about a day apart. a region without a day of scans is left out
const regionDayClimbersSchema = z
  .object({
    region: z.enum(rankedRegions),
    from: z.iso.datetime(),
    to: z.iso.datetime(),
    climbers: z.array(dayClimberSchema),
  })
  .strict()

export const dayClimbersSchema = z.array(regionDayClimbersSchema)

export type DayClimberContract = z.infer<typeof dayClimberSchema>
export type DayClimbersContract = z.infer<typeof dayClimbersSchema>
