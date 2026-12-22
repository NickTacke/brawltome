import type { ListMatch } from '../matches-model'

// null when no upload says, or none that can be right. an older api leaves it out, and then it counts from its upload
export function playedAtOf(match: ListMatch): string | null {
  return match.playedAt === undefined ? match.parsedAt : match.playedAt
}

// what stands for a match's time when nobody knows it
export function patchLabel(match: Pick<ListMatch, 'patch'>): string {
  return `Patch ${match.patch}`
}
