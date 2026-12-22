import { StatsSection } from '../../stats/StatsSection'
import type { ListMatch } from '../matches-model'
import { agoMarksOf } from './ago-marks'
import { lineOf } from './line-of'
import { MatchLine } from './MatchLine'
import { spokenAgo } from './match-row-model'
import { namesOf } from './names'
import { recordNoteOf } from './sessions'
import type { Sitting } from './sittings'
import { sittingsOf } from './sittings'
import { useFold } from './use-fold'
import { useKeptKeys } from './use-kept-keys'

const foldedTo = 5

type SittingSectionProps = { id: string; sitting: Sitting; now: Date }

function SittingSection({ id, sitting, now }: SittingSectionProps) {
  const { isOpen, toggle } = useFold(sitting.matches)
  const { matches, players, isWhole } = sitting
  const lead = players[0]
  const newest = matches[0]

  if (!lead || !newest) {
    return null
  }

  const ago = spokenAgo(newest.parsedAt, now)
  const note = isWhole && matches.length > 1 ? `${recordNoteOf(matches, lead.brawlhallaId)}, ${ago}` : ago
  const shown = isOpen ? matches : matches.slice(0, foldedTo)

  const agoMarks = agoMarksOf(
    shown.map((match) => match.parsedAt),
    now,
  )

  return (
    <StatsSection id={id} title={namesOf(players)} note={note}>
      <ul>
        {shown.map((match, place) => (
          <MatchLine
            key={match.id}
            line={lineOf(match, lead.brawlhallaId)}
            playerId={lead.brawlhallaId}
            mark={agoMarks[place]}
          />
        ))}
      </ul>
      {matches.length > foldedTo ? (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={toggle}
          className="-mx-2 mt-1 h-10 px-2 text-sm font-semibold text-soft transition-colors hover:text-strong"
        >
          {isOpen ? 'Fewer' : `${matches.length - foldedTo} more`}
        </button>
      ) : null}
    </StatsSection>
  )
}

type SittingListProps = {
  matches: ListMatch[]
  now: Date
  // more matches wait behind Show more, so the sittings at the end may not be whole
  isCut: boolean
}

// everyone's matches, by the players who keep coming back in them, the latest upload first
export function SittingList({ matches, now, isCut }: SittingListProps) {
  const sittings = sittingsOf(matches, isCut)
  const keys = useKeptKeys(sittings)

  return (
    <>
      {sittings.map((sitting, index) => (
        <SittingSection key={keys[index]} id={`sitting-${keys[index]}`} sitting={sitting} now={now} />
      ))}
    </>
  )
}
