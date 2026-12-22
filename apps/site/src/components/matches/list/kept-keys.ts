import type { ListMatch } from '../matches-model'

// the key each match's group had when it was last shown
export type KeptKeys = { byMatch: ReadonlyMap<string, string>; given: number }

export const noKeys: KeptKeys = { byMatch: new Map(), given: 0 }

type Group = { matches: ListMatch[] }

// a group of matches grows at both ends: newer ones are uploaded, older ones loaded. it keeps the key any of its
// matches had before, so what the visitor opened in it stays open
export function keysOf(groups: Group[], before: KeptKeys): { keys: string[]; kept: KeptKeys } {
  const byMatch = new Map<string, string>()
  const taken = new Set<string>()
  let { given } = before

  const keys = groups.map(({ matches }) => {
    const known = matches.map((match) => before.byMatch.get(match.id)).find((key) => key && !taken.has(key))
    const key = known ?? String(++given)

    taken.add(key)

    for (const match of matches) {
      byMatch.set(match.id, key)
    }

    return key
  })

  return { keys, kept: { byMatch, given } }
}
