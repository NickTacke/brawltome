import type { PlayerHistoryContract } from '@brawltome/contracts'
import type { LadderHistory } from '../db/standings/read-player-history'
import type { PlaySession } from '../domain/play-sessions'
import { playSessions } from '../domain/play-sessions'
import type { HistoryPoint } from '../domain/rating-history'

type LadderContract = PlayerHistoryContract['ladders'][number]
type PointContract = LadderContract['points'][number]
type SessionContract = NonNullable<LadderContract['sessions']>[number]

// leaves out which of our sources a point is from
function mapPoint({ at, region, rating, peakRating, tier, wins, games }: HistoryPoint): PointContract {
  return { at: at.toISOString(), region, rating, peakRating, tier, wins, games }
}

function mapSession({ startedAt, endedAt, ...totals }: PlaySession): SessionContract {
  return { startedAt: startedAt.toISOString(), endedAt: endedAt.toISOString(), ...totals }
}

function mapLadder({ mode, partner, before, points }: LadderHistory): LadderContract {
  return {
    mode,
    partner,
    before: before && mapPoint(before),
    points: points.map(mapPoint),
    // the 2v2 ladders are read too rarely to tell two evenings apart
    sessions: mode === '1v1' ? playSessions({ before, points }).map(mapSession) : null,
  }
}

export function mapPlayerHistory({
  season,
  ladders,
}: {
  season: number
  ladders: LadderHistory[]
}): PlayerHistoryContract {
  return { season, ladders: ladders.map(mapLadder) }
}
