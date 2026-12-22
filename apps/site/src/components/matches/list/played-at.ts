import type { ListMatch } from '../matches-model'

// a match whose file didn't say when it was played counts from its upload
export function playedAtOf(match: ListMatch): string {
  return match.playedAt ?? match.parsedAt
}
