import type { DayClimberContract, DayClimbersContract } from '@brawltome/contracts'
import type { RankedRegion, RegionChoice } from './stats-regions'

// with the skin they wore last on their best legend
type DressedClimber = DayClimberContract & { lastSkinId?: number | null }

export type RegionClimbers = Omit<DayClimbersContract[number], 'climbers'> & { climbers: DressedClimber[] }

export type Climber = DressedClimber & { region: RankedRegion }

function gainOf({ fromRating, toRating }: DayClimberContract): number {
  return toRating - fromRating
}

// somebody who changed region can climb on both boards, and then only the bigger climb counts
export function biggestClimbers(regions: RegionClimbers[], choice: RegionChoice, count: number): Climber[] {
  const climbers = regions
    .filter(({ region }) => choice === 'all' || region === choice)
    .flatMap((entry) => entry.climbers.map((climber) => ({ ...climber, region: entry.region })))
    .sort((left, right) => gainOf(right) - gainOf(left))

  const seenIds = new Set<number>()

  const once = climbers.filter(({ brawlhallaId }) => {
    const isNew = !seenIds.has(brawlhallaId)

    seenIds.add(brawlhallaId)

    return isNew
  })

  return once.slice(0, count)
}
