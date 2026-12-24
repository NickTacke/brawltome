import type { MatchSummaryContract, PlayerHistoryContract } from '@brawltome/contracts'
import type { Ladder } from '../src/components/player/history/chart-lines'
import type { ChartPoint } from '../src/components/player/rating-seasons'

type LadderPoint = Ladder['points'][number]

export function chartPoint(recordedAt: string, games: number, rating = 1500, wins = 0): ChartPoint {
  return {
    rating,
    peakRating: rating,
    tier: 'Gold 1',
    wins,
    games,
    recordedAt,
    time: Date.parse(recordedAt),
  }
}

export function ladderPoint(at: string, games: number, rating: number): LadderPoint {
  return { at, region: 'EU', rating, peakRating: rating, tier: 'Gold 1', wins: games, games }
}

export function teamWith(brawlhallaId: number, name: string | null, points: LadderPoint[]): Ladder {
  return { mode: '2v2', partner: { brawlhallaId, name }, before: null, points, sessions: null }
}

export function soloQueue(points: LadderPoint[]): Ladder {
  return { mode: 'solo2v2', partner: null, before: null, points, sessions: null }
}

export function ladderSeason(season: number, ladders: Ladder[]): PlayerHistoryContract {
  return { season, ladders }
}

type SampleMatch = { id: string; playedAt?: string | null; arrivedAt?: string | null; sides: [number[], number[]] }

// a ranked match the first side won
export function matchOf({ id, playedAt = null, arrivedAt = null, sides }: SampleMatch): MatchSummaryContract {
  const hasTeams = sides[0].length > 1

  const players = sides.flatMap((side, sideIndex) =>
    side.map((brawlhallaId) => ({
      brawlhallaId,
      name: `Player ${brawlhallaId}`,
      team: hasTeams ? sideIndex + 1 : 0,
      legendId: 3,
      legendName: 'Ember',
      legendKey: 'ember',
      kos: sideIndex === 0 ? 3 : 1,
      deaths: sideIndex === 0 ? 1 : 3,
      damageDealt: 100,
      score: null,
      isWinner: sideIndex === 0,
    })),
  )

  return {
    id,
    patch: '11.02',
    mapName: 'Mishima Dojo',
    modeName: 'Stock',
    isRanked: true,
    isCustom: false,
    queue: 'ranked',
    hasTeams,
    stocks: 3,
    durationMs: 90_000,
    parsedAt: '2026-12-23T10:00:00.000Z',
    playedAt,
    arrivedAt,
    mapPictureUrl: null,
    players: players.map((player, index) => ({ ...player, slot: index + 1 })),
  }
}
