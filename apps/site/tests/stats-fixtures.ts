import type {
  DayClimberContract,
  DayClimbersContract,
  HourlyGamesContract,
  RankedLadderContract,
  RankedLaddersContract,
  SeasonLegendContract,
  SeasonLegendsContract,
} from '@brawltome/contracts'

type Ladders = NonNullable<RankedLaddersContract>
type SeasonLegends = NonNullable<SeasonLegendsContract>

const ladderSteps = 230
const startsAt = '2026-12-16T14:00:00.000Z'

// players by rating, ten games each and half of them won
export function ladderWith(playersByRating: Record<number, number>) {
  const players = Array.from({ length: ladderSteps }, () => 0)

  for (const [rating, count] of Object.entries(playersByRating)) {
    players[(Number(rating) - 200) / 10] = count
  }

  return { players, games: players.map((count) => count * 10), wins: players.map((count) => count * 5) }
}

export function regionLadder(
  mode: RankedLadderContract['mode'],
  region: RankedLadderContract['region'],
  playersByRating: Record<number, number>,
): RankedLadderContract {
  return { mode, region, ...ladderWith(playersByRating) }
}

export function laddersOf(ladders: RankedLadderContract[]): Ladders {
  return { season: 43, startsAt, lowestRating: 200, ratingStep: 10, ladders }
}

export function legendOf(legendNameKey: string, changes: Partial<SeasonLegendContract> = {}): SeasonLegendContract {
  return {
    legendNameKey,
    weapons: ['Axe', 'Hammer'],
    players: 200,
    games: 4000,
    winRate: 0.6,
    winEdge: 0,
    winEdgeMargin: 0.01,
    picks: [{ scope: 'all', share: 0.05, lastShare: 0.05, changeMargin: 0.01 }],
    ...changes,
  }
}

export function seasonOf(legends: SeasonLegendContract[], changes: Partial<SeasonLegends> = {}): SeasonLegends {
  return {
    season: 43,
    startsAt,
    ratingFloor: 2000,
    gamesFloor: 10,
    scopes: [{ scope: 'all', players: 1304 }],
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

export function hoursOf(region: HourlyGamesContract[number]['region']): HourlyGamesContract[number] {
  return { region, games: Array.from({ length: 24 }, (_, hour) => hour * 10) }
}
