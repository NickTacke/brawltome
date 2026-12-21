import { rankedRegions } from '@brawltome/game-data/ranked'
import { z } from './zod'

const hoursPerDay = 24

// a region without a day of scans is left out
export const hourlyGamesSchema = z.array(
  z
    .object({
      region: z.enum(rankedRegions),
      // from midnight utc on, null for an hour the scans say too little about
      games: z.array(z.int().nonnegative().nullable()).length(hoursPerDay),
    })
    .strict(),
)

export type HourlyGamesContract = z.infer<typeof hourlyGamesSchema>
