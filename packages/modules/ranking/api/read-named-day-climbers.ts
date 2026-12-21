import type { DayClimbersContract } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import type { PlayerReferenceQueries } from '@brawltome/player'
import { readDayClimbers } from '../db/day-climbers'
import { enrichContestant, readReferences } from './enrich-leaderboard-entries'

// swaps each climber's captured name for their current one and adds their best legend
export async function readNamedDayClimbers(sql: Sql, references: PlayerReferenceQueries): Promise<DayClimbersContract> {
  const named: DayClimbersContract = []

  // a region at a time, because each climber takes several queries and all of them at once would fill the pool
  for (const { region, from, to, climbers } of await readDayClimbers(sql)) {
    const referenceById = await readReferences(climbers, references)

    named.push({
      region,
      from: from.toISOString(),
      to: to.toISOString(),
      climbers: climbers.map((climber) => enrichContestant(climber, referenceById)),
    })
  }

  return named
}
