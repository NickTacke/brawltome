import type { MatchList } from '../matches-model'

// the first page reloads while an upload is read and a new match pushes its last one off; keeping what was seen
// stops that match falling between the new first page and the next one loaded

export function withNextPage(shown: MatchList, next: MatchList): MatchList {
  return { matches: [...shown.matches, ...next.matches], nextCursor: next.nextCursor }
}

export function joinPages(first: MatchList, kept: MatchList | null): MatchList {
  if (!kept) {
    return first
  }

  const onFirst = new Set(first.matches.map((match) => match.id))
  const rest = kept.matches.filter((match) => !onFirst.has(match.id))

  return { matches: [...first.matches, ...rest], nextCursor: kept.nextCursor }
}
