import { rankedRegions } from '@brawltome/game-data/ranked'
import { z } from './zod'

const hoursPerDay = 24
const daysPerWeek = 7

export const busiestHoursSchema = z
  .object({
    // how many days back the oldest recorded hour goes, of any region
    days: z.int().min(1).max(daysPerWeek),
    // a region with too few known hours is left out
    regions: z.array(
      z
        .object({
          region: z.enum(rankedRegions),
          // average games per hour, from midnight utc on, and null for an hour the scans say too little about
          games: z.array(z.int().nonnegative().nullable()).length(hoursPerDay),
        })
        .strict(),
    ),
  })
  .strict()
  // null until the first hours are recorded
  .nullable()

export type BusiestHoursContract = z.infer<typeof busiestHoursSchema>
