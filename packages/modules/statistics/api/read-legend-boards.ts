import type { Database } from '@brawltome/foundation'
import type { createSeasonStartsReader } from '@brawltome/player'
import { readRefreshedLegendLooks } from '@brawltome/player'
import { readStoredLegendLooks } from '../db/legend-looks'
import type { LegendBoards } from '../domain/legend-boards'
import { boardGamesFloor, legendBoards } from '../domain/legend-boards'
import { newestLooks } from '../domain/newest-looks'
import { legendRatingFloor } from '../domain/season-picks-plan'

export type SeasonLegendBoards = { season: number; seasonStartedAt: string; boards: LegendBoards }

// the boards of every legend at once, because one legend costs the same read
export async function readLegendBoards(
  database: Database,
  cachedSeasonStarts: ReturnType<typeof createSeasonStartsReader>,
): Promise<SeasonLegendBoards> {
  const current = (await cachedSeasonStarts()).at(-1)

  if (!current) {
    throw new Error('read the legend boards: no season is known')
  }

  const floors = { startsAt: current.startsAt, ratingFloor: legendRatingFloor, gamesFloor: boardGamesFloor }

  // the job reads everybody, and a profile somebody opened is often newer
  const [stored, refreshed] = await Promise.all([
    readStoredLegendLooks(database, floors),
    readRefreshedLegendLooks(database, floors),
  ])

  return {
    season: current.season,
    seasonStartedAt: current.startsAt,
    boards: legendBoards(newestLooks(stored, refreshed)),
  }
}
