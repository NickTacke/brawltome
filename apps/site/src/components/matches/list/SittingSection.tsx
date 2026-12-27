import { FoldLine } from './FoldLine'
import { ListSection } from './ListSection'
import { lineOf } from './line-of'
import { MatchLine } from './MatchLine'
import { SittingTitle } from './SittingTitle'
import { recordOf } from './sessions'
import type { Sitting } from './sittings'
import { foldedTo, useFold } from './use-fold'

type SittingSectionProps = { id: string; sitting: Sitting; now: Date; showMoreCount: number }

// matches in a row under who played them, with their record
export function SittingSection({ id, sitting, now, showMoreCount }: SittingSectionProps) {
  const { isLong, isOpen, toggle } = useFold(id, sitting.matches, showMoreCount)
  const { matches, players, isWhole } = sitting
  const lead = players[0]

  if (!lead) {
    return null
  }

  const record = isWhole ? recordOf(matches, lead.brawlhallaId) : null
  const shown = isLong && !isOpen ? matches.slice(0, foldedTo) : matches

  return (
    <ListSection id={id} title={<SittingTitle sitting={sitting} now={now} />} record={record}>
      <ul>
        {shown.map((match) => (
          <MatchLine key={match.id} line={lineOf(match, lead.brawlhallaId)} playerId={lead.brawlhallaId} />
        ))}
        {isLong ? <FoldLine matchCount={matches.length} isWhole={isWhole} isOpen={isOpen} toggle={toggle} /> : null}
      </ul>
    </ListSection>
  )
}
