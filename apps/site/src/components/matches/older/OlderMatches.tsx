import { useRef } from 'react'
import { getMoreOlderMatches } from '../../../server/replays'
import type { AgoMark } from '../list/ago-marks'
import { patchLabel } from '../list/played-at'
import { ShowMore } from '../list/ShowMore'
import { useMatchPages } from '../list/use-match-pages'
import type { MatchList, OlderMatch, Queue } from '../matches-model'
import { queueNames } from '../matches-model'
import { OlderLine } from './OlderLine'

// a patch is shown on the first line of its run, as a time is in the other lists
function patchMarksOf(matches: OlderMatch[]): AgoMark[] {
  return matches.map((match, index) => ({
    text: patchLabel(match),
    isRepeated: match.patch === matches[index - 1]?.patch,
  }))
}

type OlderMatchesProps = { first: MatchList<OlderMatch>; queue: Queue | undefined }

// the visitor's replays from before patch 10.09. another queue starts from its own first page
export function OlderMatches(props: OlderMatchesProps) {
  return <Pages key={props.queue} {...props} />
}

function Pages({ first, queue }: OlderMatchesProps) {
  const listElement = useRef<HTMLUListElement>(null)
  const loadPage = (cursor: string) => getMoreOlderMatches({ data: { cursor, queue } })
  const pages = useMatchPages(first, loadPage, listElement)
  const { matches, nextCursor } = pages.list
  const marks = patchMarksOf(matches)

  if (matches.length === 0) {
    const kind = queue ? `${queueNames[queue]} replays` : 'replays'

    return <p className="border-t border-line/60 py-10 text-soft">No older {kind}.</p>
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
