import type { ListName, MatchList, Queue } from '../matches-model'
import { queueNames } from '../matches-model'
import { SessionList } from './SessionList'
import { SittingList } from './SittingList'
import type { MatchPages } from './use-match-pages'
import { useMatchPages } from './use-match-pages'

type PagedMatchesProps = {
  name: ListName
  first: MatchList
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
  const pages = useMatchPages({ name, first, queue })
  const { matches, nextCursor } = pages.list
  const now = new Date(loadedAt)

  if (matches.length === 0) {
    const kind = queue ? `${queueNames[queue]} matches` : 'matches'

    return <p className="border-t border-line/60 py-10 text-soft">No {kind} yet.</p>
  }

  return (
    <>
      {yourId === null ? (
        <SittingList matches={matches} now={now} isCut={nextCursor !== null} />
      ) : (
        <SessionList matches={matches} yourId={yourId} now={now} isCut={nextCursor !== null} />
      )}
      {nextCursor ? <ShowMore {...pages} /> : null}
    </>
  )
}

function ShowMore({ isLoading, hasFailed, showMore }: MatchPages) {
  const restingLabel = hasFailed ? 'Didn’t load, try again' : 'Show more'

  return (
    <div className="mt-2 flex justify-center">
      <button
        type="button"
        onClick={showMore}
        disabled={isLoading}
        className="h-11 min-w-40 rounded-control bg-raised px-5 font-semibold text-strong transition-colors hover:bg-line disabled:text-soft"
      >
        {isLoading ? 'Loading…' : restingLabel}
      </button>
    </div>
  )
}
