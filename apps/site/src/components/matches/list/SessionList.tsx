import type { ListMatch } from '../matches-model'
import { agoMarksOf } from './ago-marks'
import { ListSection } from './ListSection'
import { lineOf } from './line-of'
import { MatchLine } from './MatchLine'
import { SessionTitle } from './SessionTitle'
import { recordOf, sessionsOf } from './sessions'
import { useKeptKeys } from './use-kept-keys'
import { useVisitorClock } from './use-visitor-clock'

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
  const keys = useKeptKeys(sessions)
  const clock = useVisitorClock()

  return (
    <>
      {sessions.map((session, index) => {
        const isWhole = !isCut || index < sessions.length - 1
        // one match has its result on its own line
        const hasRecord = isWhole && session.matches.length > 1
        const agoMarks = agoMarksOf(session.matches, now)

        return (
          <ListSection
            key={keys[index]}
            id={`session-${keys[index]}`}
            title={<SessionTitle matches={session.matches} isWhole={isWhole} now={now} clock={clock} />}
            record={hasRecord ? recordOf(session.matches, yourId) : null}
          >
            <ul>
              {session.matches.map((match, place) => (
                <MatchLine key={match.id} line={lineOf(match, yourId)} playerId={yourId} mark={agoMarks[place]} />
              ))}
            </ul>
          </ListSection>
        )
      })}
    </>
  )
}
