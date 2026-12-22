import type { FirstPage } from '../list/match-pages'

type SearchStatusProps = {
  // the text searched for
  q: string | undefined
  list: FirstPage<{ id: string }>
}

function resultOf({ matches, found, nextCursor }: SearchStatusProps['list']): string {
  const count = found?.games ?? matches.length

  if (count === 0) {
    return 'No matches found'
  }

  if (!found && nextCursor !== null) {
    return `More than ${count} matches found`
  }

  return count === 1 ? '1 match found' : `${count} matches found`
}

// tells a visitor who can't see the list change what their search found
export function SearchStatus({ q, list }: SearchStatusProps) {
  return (
    <p role="status" className="sr-only">
      {q ? resultOf(list) : null}
    </p>
  )
}
