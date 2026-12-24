import type { Database } from '@brawltome/foundation'
import type { createSeasonStartsReader, LegendLook } from '@brawltome/player'
import { firstDetectedSeason, readRefreshedLegendLooks } from '@brawltome/player'
import { readStoredLegendLooks } from '../db/legend-looks'
import type { LegendBoards } from '../domain/legend-boards'
import { boardGamesFloor, legendBoards } from '../domain/legend-boards'
import { newestLooks } from '../domain/newest-looks'
import { legendRatingFloor } from '../domain/season-picks-plan'

export type SeasonLegendBoards = { season: number; seasonStartedAt: string; boards: LegendBoards }

// the job reads everybody, and a profile somebody opened is often newer
async function readNewestLooks(database: Database, startsAt: string): Promise<LegendLook[]> {
  const floors = { startsAt, ratingFloor: legendRatingFloor, gamesFloor: boardGamesFloor }

  const [stored, refreshed] = await Promise.all([
    readStoredLegendLooks(database, floors),
    readRefreshedLegendLooks(database, floors),
  ])

  return newestLooks(stored, refreshed)
}

// the boards of every legend at once, because one legend costs the same read
export async function readLegendBoards(
  database: Database,
  cachedSeasonStarts: ReturnType<typeof createSeasonStartsReader>,
): Promise<SeasonLegendBoards> {
  const current = (await cachedSeasonStarts()).at(-1)

  if (!current) {
    throw new Error('read the legend boards: no season is known')
  }

  const { season, startsAt } = current

  // until a season start has been detected a rating could be from any season
  const looks = season >= firstDetectedSeason ? await readNewestLooks(database, startsAt) : []

  return { season, seasonStartedAt: startsAt, boards: legendBoards(looks) }
}
