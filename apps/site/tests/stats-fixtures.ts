import type {
  BusiestHoursContract,
  DayClimberContract,
  DayClimbersContract,
  LadderAnswerContract,
  LadderModeContract,
  LegendPicksContract,
  PickedLegendContract,
  RegionLadderContract,
} from '@brawltome/contracts'
import type { Ladder, RegionLadder } from '../src/components/stats/ladder'
import { regionLadderOf } from '../src/components/stats/ladder'
import type { Ladders, RankedRegion } from '../src/components/stats/stats-regions'

type Hours = NonNullable<BusiestHoursContract>
type SeasonLegends = NonNullable<LegendPicksContract>

const startsAt = '2026-12-16T14:00:00.000Z'

type PlayersByRating = Record<number, number>

// players by rating, ten games each and half of them won
export function stepsWith(playersByRating: PlayersByRating): RegionLadderContract['steps'] {
  return Object.entries(playersByRating).map(([rating, players]) => ({
    rating: Number(rating),
    players,
    games: players * 10,
    wins: players * 5,
    topPercent: 100,
  }))
}

export function regionLadder(
  mode: LadderModeContract,
  region: RankedRegion,
  playersByRating: PlayersByRating,
): RegionLadder {
  return regionLadderOf({ mode, region }, stepsWith(playersByRating))
}

export function ladderWith(playersByRating: PlayersByRating): Ladder {
  const { players, tierGames, tierWins } = regionLadder('1v1', 'EU', playersByRating)

  return { players, tierGames, tierWins }
}

type RegionPlayers = Partial<Record<RankedRegion, PlayersByRating>>

// what the api answers
export function ladderAnswerOf(mode: LadderModeContract, regions: RegionPlayers): LadderAnswerContract {
  const ladders = Object.entries(regions).map(([region, playersByRating]) => {
    const steps = stepsWith(playersByRating)

    return { region, players: steps.reduce((total, { players }) => total + players, 0), steps }
  })

  return { season: 43, seasonStartedAt: startsAt, countedAt: '2026-12-21T12:00:00.000Z', mode, ladders }
}

// what the page gets
export function laddersOf(ladders: RegionLadder[]): Ladders {
  return { season: 43, startsAt, ladders }
}

export function legendOf(legendNameKey: string, changes: Partial<PickedLegendContract> = {}): PickedLegendContract {
  return {
    legendNameKey,
    weapons: ['Axe', 'Hammer'],
    players: 200,
    games: 4000,
    winRate: 0.6,
    winEdge: 0,
    winEdgeMargin: 0.01,
    picks: [{ scope: 'all', share: 0.05 }],
    changes: [{ scope: 'all', from: 0.05, to: 0.05, margin: 0.01 }],
    ...changes,
  }
}

export function seasonOf(legends: PickedLegendContract[], changes: Partial<SeasonLegends> = {}): SeasonLegends {
  return {
    season: 43,
    startsAt,
    ratingFloor: 2000,
    gamesFloor: 10,
    scopes: [{ scope: 'all', players: 1304, ladderPlayers: 2426 }],
    changeScopes: [{ scope: 'all', players: 814 }],
    legends,
    ...changes,
  }
}

export function climberOf(brawlhallaId: number, gained: number): DayClimberContract {
  return {
    brawlhallaId,
    name: `Player ${brawlhallaId}`,
    bestLegendNameKey: 'teros',
    fromRating: 1900,
    toRating: 1900 + gained,
    fromPlace: 400,
    toPlace: 20,
  }
}

export function climbersIn(
  region: DayClimbersContract[number]['region'],
  climbers: DayClimberContract[],
): DayClimbersContract[number] {
  return { region, from: '2026-12-20T20:00:00.000Z', to: '2026-12-21T20:00:00.000Z', climbers }
}

export function hoursOf(regions: Array<Hours['regions'][number]['region']>, days = 7): Hours {
  return { days, regions: regions.map(regionHoursOf) }
}

function regionHoursOf(region: Hours['regions'][number]['region']): Hours['regions'][number] {
  return { region, games: Array.from({ length: 24 }, (_, hour) => hour * 10) }
}
