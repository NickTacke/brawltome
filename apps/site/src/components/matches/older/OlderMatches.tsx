import { useRef } from 'react'
import { getMoreOlderMatches } from '../../../server/replays'
import type { AgoMark } from '../list/ago-marks'
import { patchLabel } from '../list/played-at'
import { ShowMore } from '../list/ShowMore'
import { useMatchPages } from '../list/use-match-pages'
import type { ListFilter, MatchList, OlderMatch } from '../matches-model'
import { queueNames } from '../matches-model'
import { OlderLine } from './OlderLine'

// a patch is shown on the first line of its run, as a time is in the other lists
function patchMarksOf(matches: OlderMatch[]): AgoMark[] {
  return matches.map((match, index) => ({
    text: patchLabel(match),
    isRepeated: match.patch === matches[index - 1]?.patch,
  }))
}

type OlderMatchesProps = { first: MatchList<OlderMatch>; filter: ListFilter }

// the visitor's replays from before patch 10.09. another queue or search starts from its own first page
export function OlderMatches(props: OlderMatchesProps) {
  return <Pages key={`${props.filter.queue}-${props.filter.q}`} {...props} />
}

function emptyText({ queue, q }: ListFilter): string {
  if (q) {
    return 'No matches found.'
  }

  return queue ? `No older ${queueNames[queue]} replays.` : 'No older replays.'
}

function Pages({ first, filter }: OlderMatchesProps) {
  const listElement = useRef<HTMLUListElement>(null)
  const loadPage = (cursor: string) => getMoreOlderMatches({ data: { ...filter, cursor } })
  const pages = useMatchPages(first, loadPage, listElement)
  const { matches, nextCursor } = pages.list
  const marks = patchMarksOf(matches)

  if (matches.length === 0) {
    return <p className="border-t border-line/60 py-10 text-soft">{emptyText(filter)}</p>
  }

  return (
    <div className="border-t border-line/60 pt-4 pb-8">
      <ul ref={listElement}>
        {matches.map((match, place) => (
          <OlderLine key={match.id} match={match} mark={marks[place]} />
        ))}
      </ul>
      {nextCursor !== null || pages.hasFailed ? <ShowMore {...pages} /> : null}
    </div>
  )
}
