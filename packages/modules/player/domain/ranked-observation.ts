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

// V0 keeps giving the same ranked answer for about half an hour after a read, so an answer can be this old when we get it
const v0AnswerRepeatsMs = 30 * 60 * 1000

type Standing = { games: number; at: Date }

// games only grow within a season, so a V0 answer with fewer than the ladder showed shortly before is a repeated one.
// further back it can be the first of a new season instead
export function isRepeatedV0Answer(answer: Standing, ladder: Standing): boolean {
  const answeredAfterMs = answer.at.getTime() - ladder.at.getTime()

  return answeredAfterMs >= 0 && answeredAfterMs <= v0AnswerRepeatsMs && answer.games < ladder.games
}

export function isLadderNewer(answer: Standing, ladder: Standing): boolean {
  return ladder.at.getTime() > answer.at.getTime() || isRepeatedV0Answer(answer, ladder)
}

function newerValues(current: RankedValues, observation: RankedObservation, refreshedAt: Date): RankedValues | null {
  const { rating, peakRating, tier, wins, games, observedAt } = observation

  if (!observedAt || rating === null || peakRating === null || wins === null || games === null) {
    return null
  }

  if (!isLadderNewer({ games: current.games, at: refreshedAt }, { games, at: observedAt })) {
    return null
  }

  return { rating, peakRating, tier: tier ?? current.tier, wins, games }
}

// solo queue and fixed team numbers from a leaderboard observation with newer values than the ones shown; names, regions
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
