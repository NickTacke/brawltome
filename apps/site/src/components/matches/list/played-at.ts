import type { ListMatch } from '../matches-model'

// when an upload says it was played, or about when, by its arrival from another site. null when neither tells. an
// older api leaves both out, and then a match counts from when it was read
export function playedAtOf(match: Pick<ListMatch, 'parsedAt' | 'playedAt' | 'arrivedAt'>): string | null {
  if (match.playedAt === undefined) {
    return match.parsedAt
  }

  return match.playedAt ?? match.arrivedAt ?? null
}

// what stands for a match's time when nobody knows it
export function patchLabel(match: Pick<ListMatch, 'patch'>): string {
  return `Patch ${match.patch}`
}
