import type { Database } from '@brawltome/foundation'
import { readRankedLadders } from './read-ranked-ladders'
import { readSeasonStarts } from './read-season-starts'

// a ladder nobody stands on yet is left out, and a day that was already recorded stays as it is
export async function recordLadderDay(database: Database, day: string): Promise<number> {
  const answer = await readRankedLadders(database, await readSeasonStarts(database))

  if (!answer) {
    return 0
  }

  const { season, lowestRating, ratingStep } = answer

  const rows = answer.ladders
    .filter(({ players }) => players.some((count) => count > 0))
    .map((ladder) => ({ day, season, lowest_rating: lowestRating, rating_step: ratingStep, ...ladder }))

  if (rows.length === 0) {
    return 0
  }

  const { count } = await database.sql`
    INSERT INTO players.ladder_days ${database.sql(rows)}
    ON CONFLICT (day, mode, region) DO NOTHING
  `

  return count
}
