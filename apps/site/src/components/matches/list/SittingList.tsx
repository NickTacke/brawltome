import type { ListMatch } from '../matches-model'
import { agoMarksOf } from './ago-marks'
import { ListSection } from './ListSection'
import { lineOf } from './line-of'
import { MatchLine } from './MatchLine'
import { SittingTitle } from './SittingTitle'
import { recordOf } from './sessions'
import type { Sitting } from './sittings'
import { sittingsOf } from './sittings'
import { useFold } from './use-fold'
import { useKeptKeys } from './use-kept-keys'

const foldedTo = 5

type SittingSectionProps = { id: string; sitting: Sitting; now: Date; showMoreCount: number }

function SittingSection({ id, sitting, now, showMoreCount }: SittingSectionProps) {
  const { isOpen, toggle } = useFold(sitting.matches, showMoreCount)
  const { matches, players, isWhole } = sitting
  const lead = players[0]

  if (!lead) {
    return null
  }

  // one match has its result on its own line
  const record = isWhole && matches.length > 1 ? recordOf(matches, lead.brawlhallaId) : null
  const shown = isOpen ? matches : matches.slice(0, foldedTo)

  const agoMarks = agoMarksOf(shown, now)

  return (
    <ListSection id={id} title={<SittingTitle players={players} />} record={record}>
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
    </ListSection>
  )
}

type SittingListProps = {
  matches: ListMatch[]
  now: Date
  // more matches wait behind Show more, so the sittings at the end may not be whole
  isCut: boolean
  // how often the visitor asked for more
  showMoreCount: number
}

// everyone's matches, by the players who keep coming back in them, the latest played first
export function SittingList({ matches, now, isCut, showMoreCount }: SittingListProps) {
  const sittings = sittingsOf(matches, isCut)
  const keys = useKeptKeys(sittings)

  return (
    <>
      {sittings.map((sitting, index) => (
        <SittingSection
          key={keys[index]}
          id={`sitting-${keys[index]}`}
          sitting={sitting}
          now={now}
          showMoreCount={showMoreCount}
        />
      ))}
    </>
  )
}
