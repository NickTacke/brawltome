import { useState } from 'react'
import { StatsSection } from '../../stats/StatsSection'
import type { ListMatch } from '../matches-model'
import { agoMarksOf } from './ago-marks'
import { lineOf } from './line-of'
import { MatchLine } from './MatchLine'
import { shortAgo } from './match-row-model'
import { namesOf } from './names'
import { recordNoteOf } from './sessions'
import type { Sitting } from './sittings'
import { sittingsOf } from './sittings'

const foldedTo = 5

// a sitting still being uploaded gets a new newest match, so it is known by its oldest and stays open
function SittingSection({ sitting, now }: { sitting: Sitting; now: Date }) {
  const [isOpen, setIsOpen] = useState(false)
  const { matches, players } = sitting
  const lead = players[0]
  const newest = matches[0]

  if (!lead || !newest) {
    return null
  }

  const ago = `${shortAgo(newest.parsedAt, now)} ago`
  const note = matches.length > 1 ? `${recordNoteOf(matches, lead.brawlhallaId)}, ${ago}` : ago
  const shown = isOpen ? matches : matches.slice(0, foldedTo)

  const agoMarks = agoMarksOf(
    shown.map((match) => match.parsedAt),
    now,
  )

  return (
    <StatsSection id={`sitting-${sitting.key}`} title={namesOf(players)} note={note}>
      <ul>
        {shown.map((match, place) => (
          <MatchLine
            key={match.id}
            line={lineOf(match, lead.brawlhallaId)}
            playerId={lead.brawlhallaId}
            ago={agoMarks[place] ?? null}
          />
        ))}
      </ul>
      {matches.length > foldedTo ? (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="-mx-2 mt-1 h-10 px-2 text-sm font-semibold text-soft transition-colors hover:text-strong"
        >
          {isOpen ? 'Fewer' : `${matches.length - foldedTo} more`}
        </button>
      ) : null}
    </StatsSection>
  )
}

// everyone's matches, by the players who keep coming back in them, the latest upload first
export function SittingList({ matches, now }: { matches: ListMatch[]; now: Date }) {
  return (
    <>
      {sittingsOf(matches).map((sitting) => (
        <SittingSection key={sitting.key} sitting={sitting} now={now} />
      ))}
    </>
  )
}
