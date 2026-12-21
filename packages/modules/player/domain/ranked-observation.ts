export type RankedValues = {
  rating: number
  peakRating: number
  tier: string
  wins: number
  games: number
}

// what the leaderboard last showed; every field is null when it never listed the player or team
export type RankedObservation = { [Value in keyof RankedValues]: RankedValues[Value] | null } & {
  observedAt: Date | null
}

type RegionalValues = RankedValues & { region: string }
type RegionalObservation = RankedObservation & { region: string | null }

function newerValues(current: RankedValues, observation: RankedObservation, refreshedAt: Date): RankedValues | null {
  const { rating, peakRating, tier, wins, games, observedAt } = observation

  if (!observedAt || observedAt.getTime() <= refreshedAt.getTime()) {
    return null
  }

  if (rating === null || peakRating === null || wins === null || games === null) {
    return null
  }

  return { rating, peakRating, tier: tier ?? current.tier, wins, games }
}

// solo queue and fixed team numbers from a leaderboard observation newer than the values shown; names, regions
// and ranks stay with the V0 snapshot
export function withNewerObservation(
  current: RankedValues,
  observation: RankedObservation,
  refreshedAt: Date,
): RankedValues {
  return newerValues(current, observation, refreshedAt) ?? current
}

// the leaderboard re-observes ranked 1v1 standings every scan, so a player's numbers can be newer there than in
// the last V0 refresh. only those numbers and their region move; ranks, legends and teams stay with the V0 snapshot
export function withNewerOneVsOneObservation(
  current: RegionalValues,
  observation: RegionalObservation,
  refreshedAt: Date,
): RegionalValues {
  const newer = newerValues(current, observation, refreshedAt)

  if (!newer || !observation.region) {
    return current
  }

  return { ...newer, region: observation.region }
}
