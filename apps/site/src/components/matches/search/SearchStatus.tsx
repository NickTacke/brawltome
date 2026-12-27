import type { FirstPage } from '../list/match-pages'

type SearchStatusProps = {
  // the text searched for
  q: string | undefined
  list: FirstPage<{ id: string }>
  hasFailed: boolean
}

function resultOf({ matches, found, nextCursor }: SearchStatusProps['list']): string {
  const count = found ? found.games + (found.others ?? 0) : matches.length

  if (count === 0) {
    return 'No matches found'
  }

  if (!found && nextCursor !== null) {
    return `More than ${count} matches found`
  }

  return count === 1 ? '1 match found' : `${count} matches found`
}

// tells a visitor who can't see the list change what their search found
export function SearchStatus({ q, list, hasFailed }: SearchStatusProps) {
  if (hasFailed) {
    return (
      <p role="status" className="sr-only">
        The matches didn’t load
      </p>
    )
  }

  return (
    <p role="status" className="sr-only">
      {q ? resultOf(list) : null}
    </p>
  )
}
