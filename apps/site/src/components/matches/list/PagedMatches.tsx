import type { ComponentProps } from 'react'
import { useRef } from 'react'
import { getMoreMatches } from '../../../server/replays'
import type { ListFilter, ListName } from '../matches-model'
import { queueNames } from '../matches-model'
import { Remembered } from '../memory/Remembered'
import { FoundList } from './FoundList'
import type { FirstPage } from './match-pages'
import { SessionList } from './SessionList'
import { ShowMore } from './ShowMore'
import { SittingList } from './SittingList'
import { useMatchPages } from './use-match-pages'

type PagedMatchesProps = {
  name: ListName
  first: FirstPage
  filter: ListFilter
  // whose list it is; null for everyone's
  yourId: number | null
  loadedAt: string
}

// a list and its Show more. another list, queue or search starts from its own first page
export function PagedMatches(props: PagedMatchesProps) {
  const listKey = `${props.name}-${props.filter.queue}-${props.filter.q}`

  return (
    <Remembered key={listKey} part={listKey}>
      <Pages {...props} />
    </Remembered>
  )
}

function emptyText({ queue, q }: ListFilter): string {
  if (q) {
    return 'No matches found.'
  }

  return queue ? `No ${queueNames[queue]} matches yet.` : 'No matches yet.'
}

type YourMatchesProps = ComponentProps<typeof SessionList> & Pick<FirstPage, 'found'>

// an api that doesn't know of searching finds nothing, and sends the whole list
function YourMatches({ found, isCut, ...props }: YourMatchesProps) {
  return found ? <FoundList found={found} {...props} /> : <SessionList isCut={isCut} {...props} />
}

function Pages({ name, first, filter, yourId, loadedAt }: PagedMatchesProps) {
  const listElement = useRef<HTMLDivElement>(null)
  const loadPage = (cursor: string) => getMoreMatches({ data: { ...filter, list: name, cursor } })
  const pages = useMatchPages(first, loadPage, listElement)
  const { matches, nextCursor } = pages.list
  const now = new Date(loadedAt)
  const isCut = nextCursor !== null

  if (matches.length === 0) {
    return <p className="border-t border-line/60 py-10 text-soft">{emptyText(filter)}</p>
  }

  return (
    <>
      <div ref={listElement}>
        {yourId === null ? (
          <SittingList matches={matches} now={now} isCut={isCut} showMoreCount={pages.showMoreCount} />
        ) : (
          <YourMatches matches={matches} found={first.found} yourId={yourId} now={now} isCut={isCut} />
        )}
      </div>
      {isCut || pages.hasFailed ? <ShowMore {...pages} /> : null}
    </>
  )
}
