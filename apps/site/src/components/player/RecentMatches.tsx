import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import type { Line } from '../matches/list/line-of'
import type { RowPlayer } from '../matches/list/match-row-model'
import { shortAgo } from '../matches/list/match-row-model'
import { namesOf } from '../matches/list/names'
import { ResultFigure } from '../matches/list/ResultFigure'
import { RatingChange } from './ChartReadout'
import { modeNames, partnerName } from './chart-lines'
import type { LadderRun, RecentEntry } from './recent-matches'

const rowLook = 'flex h-[3.125rem] items-center gap-3 -mx-2 rounded-md px-2 transition-colors hover:bg-white/[0.04]'

type RowPartsProps = { figure: ReactNode; title: string; note: string; end: ReactNode }

// how it went first, in its colour, so a column of them reads as a run of form
function RowParts({ figure, title, note, end }: RowPartsProps) {
  return (
    <>
      <span className="min-w-12 shrink-0 text-lg font-bold tracking-tight tabular-nums">{figure}</span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-sm font-semibold text-strong">{title}</span>
        <span className="numeric mt-0.5 block truncate text-xs text-soft">{note}</span>
      </span>
      <span className="numeric shrink-0 text-right text-sm text-soft">{end}</span>
    </>
  )
}

function runTitle({ mode, partner }: LadderRun): string {
  if (partner) {
    return `2v2 with ${partnerName(partner)}`
  }

  return modeNames[mode]
}

type RunHandlers = { onPoint: (run: LadderRun | null) => void; onPick: (run: LadderRun) => void }
type RunRowProps = RunHandlers & { run: LadderRun; when: string }

// pointing at one lights its part of the graph beside it, and a click brings up the graph it is on
function RunRow({ run, when, onPoint, onPick }: RunRowProps) {
  const { games, wins, ratingChange } = run

  return (
    <li>
      <button
        type="button"
        className={`${rowLook} w-[calc(100%+1rem)] cursor-pointer text-left`}
        onPointerEnter={() => onPoint(run)}
        onPointerLeave={() => onPoint(null)}
        onClick={() => onPick(run)}
      >
        <RowParts
          figure={ratingChange === 0 ? <span className="text-soft">±0</span> : <RatingChange change={ratingChange} />}
          title={runTitle(run)}
          note={`${when} · ${games} ${games === 1 ? 'game' : 'games'}`}
          end={
            <>
              <span className="font-bold text-text">{wins}</span>W{' '}
              <span className="font-bold text-text">{games - wins}</span>L
            </>
          }
        />
      </button>
    </li>
  )
}

function Faces({ players }: { players: RowPlayer[] }) {
  return players.map((player) => (
    <img
      key={player.slot}
      src={legendAvatarUrl(player.legendKey)}
      alt={player.legendName}
      loading="lazy"
      className="size-7 rounded bg-raised object-cover object-top"
    />
  ))
}

function MatchRow({ line, when }: { line: Line; when: string }) {
  const { match, lead, others } = line

  return (
    <li>
      {/* opening a match has its art drawn, so a hover must not */}
      <Link to="/match/$id" params={{ id: match.id }} preload={false} className={rowLook}>
        <RowParts
          figure={<ResultFigure line={line} />}
          title={`vs ${namesOf(others)}`}
          note={`${when} · ${match.mapName}`}
          end={
            <span className="flex items-center gap-0.5">
              {/* two teams of faces leave no room for the names in a narrow list, and whose page it is stays clear */}
              <span className={`mr-1.5 flex gap-0.5 ${lead.length > 1 ? '@max-[19rem]:hidden' : ''}`}>
                <Faces players={lead} />
              </span>
              <Faces players={others} />
            </span>
          }
        />
      </Link>
    </li>
  )
}

type RecentMatchesProps = RunHandlers & { entries: RecentEntry[]; loadedAt: string }

export function RecentMatches({ entries, loadedAt, ...runHandlers }: RecentMatchesProps) {
  const now = new Date(loadedAt)
  const agoOf = (entry: RecentEntry) => shortAgo(new Date(entry.at).toISOString(), now)

  return (
    <div data-recent-matches className="@container min-w-0">
      <h3 className="flex h-7 items-center text-base font-bold text-strong">Recent matches</h3>
      {entries.length === 0 ? (
        <p className="mt-2 text-sm text-soft">Nothing yet. New ranked games show up here within a few hours.</p>
      ) : (
        <ul className="mt-1">
          {entries.map((entry) =>
            entry.kind === 'run' ? (
              <RunRow key={`${entry.run.lineId}-${entry.at}`} run={entry.run} when={agoOf(entry)} {...runHandlers} />
            ) : (
              <MatchRow key={entry.line.match.id} line={entry.line} when={entry.undatedLabel ?? agoOf(entry)} />
            ),
          )}
        </ul>
      )}
    </div>
  )
}
