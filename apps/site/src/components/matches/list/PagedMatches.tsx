import type { ComponentProps } from 'react'
import { useRef } from 'react'
import { getMoreMatches } from '../../../server/replays'
import type { ListFilter, ListName } from '../matches-model'
import { Remembered } from '../memory/Remembered'
import { EmptyList } from './EmptyList'
import { FoundList } from './FoundList'
import type { FirstPage } from './match-pages'
import { SessionList } from './SessionList'
import { ShowMore } from './ShowMore'
import { SittingList } from './SittingList'
import { useMatchPages } from './use-match-pages'
import { splitByPlayer } from './your-runs'

type PagedMatchesProps = {
  name: ListName
  first: FirstPage
  filter: ListFilter
  // whose list it is; null for everyone's, and for a visitor who linked no player
  yourId: number | null
  loadedAt: string
  // an empty list leads to everyone's, where that isn't the list itself and has some
  hasEveryones?: boolean
}

// a list and its Show more. another list, queue or search starts from its own first page
export function PagedMatches(props: PagedMatchesProps) {
  const listKey = `${props.name}-${props.filter.queue}-${props.filter.q}-${props.filter.unranked}`

  return (
    <Remembered key={listKey} part={listKey}>
      <Pages {...props} />
    </Remembered>
  )
}

type YourMatchesProps = ComponentProps<typeof SessionList> & Pick<FirstPage, 'found'>

// an api that doesn't know of searching finds nothing, and sends the whole list
function YourMatches({ found, ...props }: YourMatchesProps) {
  if (!found) {
    return <SessionList {...props} />
  }

  const { yourId, matches, ...list } = props
  const { own, others } = splitByPlayer(matches, yourId)

  return (
    <>
      {own.length > 0 ? <FoundList matches={own} found={found} yourId={yourId} now={list.now} /> : null}
      <SittingList matches={others} listed={matches} {...list} />
    </>
  )
}

function Pages({ name, first, filter, yourId, loadedAt, hasEveryones = false }: PagedMatchesProps) {
  const listElement = useRef<HTMLDivElement>(null)
  const loadPage = (cursor: string) => getMoreMatches({ data: { ...filter, list: name, cursor } })
  const pages = useMatchPages(first, loadPage, listElement)
  const { matches, nextCursor } = pages.list
  const now = new Date(loadedAt)
  const isCut = nextCursor !== null
  const list = { matches, now, isCut, showMoreCount: pages.showMoreCount }

  if (matches.length === 0) {
    return <EmptyList filter={filter} hasEveryones={hasEveryones} />
  }

  return (
    <>
      <div ref={listElement}>
        {yourId === null ? <SittingList {...list} /> : <YourMatches {...list} found={first.found} yourId={yourId} />}
      </div>
      {isCut || pages.hasFailed ? <ShowMore {...pages} /> : null}
    </>
  )
}
