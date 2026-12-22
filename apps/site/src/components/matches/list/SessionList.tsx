import { StatsSection } from '../../stats/StatsSection'
import type { ListMatch } from '../matches-model'
import { agoMarksOf } from './ago-marks'
import { lineOf } from './line-of'
import { MatchLine } from './MatchLine'
import { playedAtOf } from './played-at'
import { sessionLabelsOf } from './session-labels'
import { recordNoteOf, sessionsOf } from './sessions'
import { useClockOffset } from './use-clock-offset'

type SessionListProps = {
  matches: ListMatch[]
  yourId: number
  now: Date
  // more matches wait behind Show more, so the oldest session shown may not be whole
  isCut: boolean
}

// the visitor's own matches, session by session
export function SessionList({ matches, yourId, now, isCut }: SessionListProps) {
  const sessions = sessionsOf(matches)
  const labels = sessionLabelsOf(sessions, now, useClockOffset())

  return (
    <>
      {sessions.map((session, index) => {
        const isWhole = !isCut || index < sessions.length - 1
        const agoMarks = agoMarksOf(session.matches.map(playedAtOf), now)

        return (
          <StatsSection
            key={session.key}
            id={`session-${session.key}`}
            title={labels[index] ?? ''}
            note={isWhole ? recordNoteOf(session.matches, yourId) : undefined}
          >
            <ul>
              {session.matches.map((match, place) => (
                <MatchLine
                  key={match.id}
                  line={lineOf(match, yourId)}
                  playerId={yourId}
                  ago={agoMarks[place] ?? null}
                />
              ))}
            </ul>
          </StatsSection>
        )
      })}
    </>
  )
}
