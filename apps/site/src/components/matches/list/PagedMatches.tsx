import { useRef } from 'react'
import { getMoreMatches } from '../../../server/replays'
import type { ListName, Queue } from '../matches-model'
import { queueNames } from '../matches-model'
import type { FirstPage } from './match-pages'
import { SessionList } from './SessionList'
import { ShowMore } from './ShowMore'
import { SittingList } from './SittingList'
import { useMatchPages } from './use-match-pages'

type PagedMatchesProps = {
  name: ListName
  first: FirstPage
  queue: Queue | undefined
  // whose list it is; null for everyone's
  yourId: number | null
  loadedAt: string
}

// a list and its Show more. another list or queue starts from its own first page
export function PagedMatches(props: PagedMatchesProps) {
  return <Pages key={`${props.name}-${props.queue}`} {...props} />
}

function Pages({ name, first, queue, yourId, loadedAt }: PagedMatchesProps) {
  const listElement = useRef<HTMLDivElement>(null)
  const loadPage = (cursor: string) => getMoreMatches({ data: { list: name, cursor, queue } })
  const pages = useMatchPages(first, loadPage, listElement)
  const { matches, nextCursor } = pages.list
  const now = new Date(loadedAt)
  const isCut = nextCursor !== null

  if (matches.length === 0) {
    const kind = queue ? `${queueNames[queue]} matches` : 'matches'

    return <p className="border-t border-line/60 py-10 text-soft">No {kind} yet.</p>
  }

  return (
    <>
      <div ref={listElement}>
        {yourId === null ? (
          <SittingList matches={matches} now={now} isCut={isCut} showMoreCount={pages.showMoreCount} />
        ) : (
          <SessionList matches={matches} yourId={yourId} now={now} isCut={isCut} />
        )}
      </div>
      {isCut || pages.hasFailed ? <ShowMore {...pages} /> : null}
    </>
  )
}
