import { RecentMatchRow } from './RecentMatchRow'
import type { RunHandlers } from './RecentRun'
import { RecentRun } from './RecentRun'
import type { LadderRun, RecentMatch, RecentRows } from './recent-matches'

function MatchItem({ match, now }: { match: RecentMatch; now: Date }) {
  return (
    <li>
      <RecentMatchRow match={match} now={now} />
    </li>
  )
}

type RecentMatchesProps = RunHandlers & { rows: RecentRows; pickedRun: LadderRun | null; loadedAt: string }

export function RecentMatches({ rows: { timed, untimed }, pickedRun, loadedAt, ...runHandlers }: RecentMatchesProps) {
  const now = new Date(loadedAt)
  const hasBoth = timed.length > 0 && untimed.length > 0

  return (
    <div data-recent-matches className="@container min-w-0">
      <h3 className="flex h-7 items-center text-base font-bold text-strong">Recent matches</h3>
      {timed.length + untimed.length === 0 && <p className="mt-2 text-sm text-soft">Nothing yet</p>}
      {timed.length > 0 && (
        <ul>
          {timed.map((row) =>
            row.kind === 'run' ? (
              <RecentRun
                key={`${row.run.lineId}-${row.at}`}
                run={row.run}
                matches={row.matches}
                isPicked={row.run === pickedRun}
                now={now}
                {...runHandlers}
              />
            ) : (
              <MatchItem key={row.match.line.match.id} match={row.match} now={now} />
            ),
          )}
        </ul>
      )}
      {untimed.length > 0 && (
        <ul className={hasBoth ? 'border-t border-line/70' : ''}>
          {untimed.map((match) => (
            <MatchItem key={match.line.match.id} match={match} now={now} />
          ))}
        </ul>
      )}
    </div>
  )
}
