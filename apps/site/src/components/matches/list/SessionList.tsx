import type { ListMatch } from '../matches-model'
import { ListSection } from './ListSection'
import { lineOf } from './line-of'
import { MatchLine } from './MatchLine'
import { SessionTitle } from './SessionTitle'
import { SittingSection } from './SittingSection'
import { recordOf } from './sessions'
import { useKeptKeys } from './use-kept-keys'
import type { VisitorClock } from './use-visitor-clock'
import { useVisitorClock } from './use-visitor-clock'
import type { SessionRun } from './your-runs'
import { yourRunsOf } from './your-runs'

type SessionSectionProps = { id: string; run: SessionRun; yourId: number; now: Date; clock: VisitorClock }

function SessionSection({ id, run: { matches, isWhole }, yourId, now, clock }: SessionSectionProps) {
  return (
    <ListSection
      id={id}
      title={<SessionTitle matches={matches} isWhole={isWhole} now={now} clock={clock} />}
      record={isWhole ? recordOf(matches, yourId) : null}
    >
      <ul>
        {matches.map((match) => (
          <MatchLine key={match.id} line={lineOf(match, yourId)} playerId={yourId} />
        ))}
      </ul>
    </ListSection>
  )
}

type SessionListProps = {
  matches: ListMatch[]
  yourId: number
  now: Date
  // more matches wait behind Show more, so the oldest session shown may not be whole
  isCut: boolean
  // how often the visitor asked for more
  showMoreCount: number
}

// the visitor's own matches, session by session. what they uploaded without their linked player in it, such as another
// account's, stands between them under who played it
export function SessionList({ matches, yourId, now, isCut, showMoreCount }: SessionListProps) {
  const runs = yourRunsOf(matches, yourId, isCut)
  const keys = useKeptKeys(runs)
  const clock = useVisitorClock()

  return (
    <>
      {runs.map((run, index) => {
        const key = keys[index]

        return run.kind === 'session' ? (
          <SessionSection key={key} id={`session-${key}`} run={run} yourId={yourId} now={now} clock={clock} />
        ) : (
          <SittingSection key={key} id={`sitting-${key}`} sitting={run} now={now} showMoreCount={showMoreCount} />
        )
      })}
    </>
  )
}
