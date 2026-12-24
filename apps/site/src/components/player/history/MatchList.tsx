import { ChevronDown } from 'lucide-react'
import type { RefObject } from 'react'
import { useEffect, useEffectEvent, useState } from 'react'
import type { MatchPages } from '../../matches/list/use-match-pages'
import type { ChartPart } from './chart-parts'
import { partLabel } from './chart-parts'
import { MatchRow } from './MatchRow'
import type { PlayerMatch } from './player-matches'

const firstShown = 3
const shownByMore = 5

type ShowMoreProps = Pick<MatchPages, 'isLoading' | 'hasFailed'> & { onPress: () => void }

// disabled while loading would drop the keyboard's place on the page, so the button only says it is
function ShowMore({ isLoading, hasFailed, onPress }: ShowMoreProps) {
  const restingLabel = hasFailed ? 'Didn’t load, try again' : 'Show more'

  return (
    <div className="mt-2 flex justify-center">
      <button
        type="button"
        aria-disabled={isLoading}
        onClick={onPress}
        className="flex min-h-6 items-center gap-1.5 text-sm font-semibold text-soft transition-colors hover:text-strong"
      >
        {isLoading ? 'Loading…' : restingLabel}
        <ChevronDown aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}

type MatchListProps = {
  matches: PlayerMatch[]
  // when none of the newest was in the mode of the graph
  isOfAllModes: boolean
  // the days of the graph these are from, null for all of them
  part: ChartPart | null
  onShowAll: () => void
  // the pages after the ones loaded, null when these are all there are
  pages: Pick<MatchPages, 'isLoading' | 'hasFailed' | 'showMore'> | null
  listElement: RefObject<HTMLUListElement | null>
  now: Date
}

export function MatchList({ matches, isOfAllModes, part, onShowAll, pages, listElement, now }: MatchListProps) {
  const [count, setCount] = useState(firstShown)
  const hasMore = matches.length > count || pages !== null
  const isShort = count > firstShown && matches.length < count
  const canLoad = pages !== null && !pages.isLoading && !pages.hasFailed

  const loadNext = useEffectEvent(() => pages?.showMore())

  // a page can come without one match of this mode or these days, and then the next one follows
  useEffect(() => {
    if (isShort && canLoad) {
      loadNext()
    }
  }, [isShort, canLoad])

  function showMore() {
    if (matches.length < count + shownByMore) {
      pages?.showMore()
    }

    setCount(Math.min(count, matches.length) + shownByMore)
  }

  return (
    <div className="@container mt-4">
      <div className="flex h-9 items-center gap-2.5">
        <h3 className="font-bold text-strong">Matches</h3>
        {isOfAllModes && <span className="text-sm text-soft">All modes</span>}
        {part && (
          <>
            <span className="numeric text-sm text-soft">{partLabel(part)}</span>
            <button
              type="button"
              onClick={onShowAll}
              className="ml-auto h-9 text-sm font-semibold text-soft transition-colors hover:text-strong"
            >
              Show all
            </button>
          </>
        )}
      </div>
      <ul ref={listElement}>
        {matches.slice(0, count).map((match) => (
          <MatchRow key={match.line.match.id} match={match} now={now} />
        ))}
      </ul>
      {hasMore && (
        <ShowMore isLoading={pages?.isLoading ?? false} hasFailed={pages?.hasFailed ?? false} onPress={showMore} />
      )}
    </div>
  )
}
