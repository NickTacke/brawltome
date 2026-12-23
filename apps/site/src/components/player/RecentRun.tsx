import { shortAgo } from '../matches/list/match-row-model'
import { RatingChange } from './ChartReadout'
import { modeNames, partnerName } from './chart-lines'
import { formatGrouped } from './player-format'
import { MatchInRun } from './RecentMatchRow'
import { RecentRow, rowLook } from './RecentRow'
import type { LadderRun, RecentMatch } from './recent-matches'

const hourMs = 60 * 60 * 1000

export function runTitle({ mode, partner }: LadderRun): string {
  return partner ? `2v2 with ${partnerName(partner)}` : modeNames[mode]
}

// the 2v2 ladders are read hours after the games, so minutes would claim too much
function runAgo({ mode, to }: LadderRun, now: Date): string {
  const at = mode === '1v1' ? to : Math.min(to, now.getTime() - hourMs)

  return shortAgo(new Date(at).toISOString(), now)
}

export type RunHandlers = { onPoint: (run: LadderRun | null) => void; onPick: (run: LadderRun) => void }

type RecentRunProps = RunHandlers & { run: LadderRun; matches: RecentMatch[]; isPicked: boolean; now: Date }

// pointing at one lights its part of the graph beside it, and a click brings up the graph it is on
export function RecentRun({ run, matches, isPicked, now, onPoint, onPick }: RecentRunProps) {
  const { games, wins, ratingChange, rating } = run

  return (
    <li onPointerEnter={() => onPoint(run)} onPointerLeave={() => onPoint(null)}>
      <button
        type="button"
        aria-pressed={isPicked}
        className={`h-12 ${rowLook} cursor-pointer ${isPicked ? 'bg-white/[0.04]' : ''}`}
        onClick={() => onPick(run)}
      >
        <RecentRow
          figure={ratingChange === 0 ? <span className="text-soft">±0</span> : <RatingChange change={ratingChange} />}
          title={runTitle(run)}
          note={
            <>
              {runAgo(run, now)} · <span className="text-text">{formatGrouped(rating)}</span>
            </>
          }
          end={
            <>
              <span className="font-bold text-text">{wins}</span>W{' '}
              <span className="font-bold text-text">{games - wins}</span>L
            </>
          }
        />
      </button>
      {matches.length > 0 && (
        <div className="-mt-1.5 pb-1.5">
          {matches.map((match) => (
            <MatchInRun key={match.line.match.id} match={match} />
          ))}
        </div>
      )}
    </li>
  )
}
