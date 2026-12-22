import { useState } from 'react'
import type { ListMatch } from '../matches-model'
import { keysOf, noKeys } from './kept-keys'

type Group = { matches: ListMatch[] }

function contentsOf(groups: Group[]): string {
  return groups.map(({ matches }) => matches.map((match) => match.id).join(' ')).join(', ')
}

// a key for each group of matches that it keeps while it grows
export function useKeptKeys(groups: Group[]): string[] {
  const contents = contentsOf(groups)
  const [last, setLast] = useState(() => ({ contents, ...keysOf(groups, noKeys) }))

  if (contents === last.contents) {
    return last.keys
  }

  const next = { contents, ...keysOf(groups, last.kept) }

  setLast(next)

  return next.keys
}
