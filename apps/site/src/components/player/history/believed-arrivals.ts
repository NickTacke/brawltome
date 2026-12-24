import type { MatchSummaryContract } from '@brawltome/contracts'

type Arrival = { id: string; at: number; durationMs: number }

function arrivalsInOrder(matches: MatchSummaryContract[]): Arrival[] {
  const arrivals = matches.flatMap(({ id, arrivedAt, durationMs }) =>
    arrivedAt ? [{ id, at: Date.parse(arrivedAt), durationMs }] : [],
  )

  return arrivals.toSorted((left, right) => left.at - right.at)
}

// closer together than the later one took to play, so they were sent in one go, maybe days after
function cameTogether(earlier: Arrival | undefined, later: Arrival | undefined): boolean {
  return earlier !== undefined && later !== undefined && later.at - earlier.at < later.durationMs
}

// when each match of one player arrived, for those that seem to have been sent as they ended
export function believedArrivals(matches: MatchSummaryContract[]): Map<string, number> {
  const arrivals = arrivalsInOrder(matches)

  const believed = arrivals.filter(
    (arrival, index) => !cameTogether(arrivals[index - 1], arrival) && !cameTogether(arrival, arrivals[index + 1]),
  )

  return new Map(believed.map(({ id, at }) => [id, at]))
}
