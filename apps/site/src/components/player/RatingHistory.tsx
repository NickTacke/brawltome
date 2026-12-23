import type { MatchSummaryContract, SeasonStartContract } from '@brawltome/contracts'
import { useMemo, useState } from 'react'
import { Choices } from '../stats/StatsSection'
import { RatingChange } from './ChartReadout'
import type { ChartLine, ChartMode, Ladder, LinesByMode } from './chart-lines'
import { linesByMode, modeNames } from './chart-lines'
import { LineTiles } from './LineTiles'
import { MobileCollapse } from './MobileCollapse'
import { formatGrouped } from './player-format'
import { RatingChart } from './RatingChart'
import { RecentMatches } from './RecentMatches'
import type { HistoryPoint } from './rating-seasons'
import { lastPoint } from './rating-seasons'
import type { LadderRun } from './recent-matches'
import { recentRows } from './recent-matches'

const sectionTitle = 'flex h-9 items-center text-xl font-bold text-strong'
const plotHeight = 'h-[17rem]'
const chartModes: ChartMode[] = ['1v1', '2v2', 'solo2v2']
const restLabels: Record<ChartMode, string> = { '1v1': 'Older', '2v2': 'More teams', solo2v2: 'More' }

function LineTotals({ line: { points, isCurrent } }: { line: ChartLine }) {
  const first = points[0]
  const last = lastPoint(points)

  const facts = [
    { label: 'Started', value: first.rating },
    { label: isCurrent ? 'Now' : 'Ended', value: last.rating },
  ]

  return (
    <div className="flex items-baseline gap-3 text-[0.8125rem] whitespace-nowrap text-soft tabular-nums">
      {facts.map(({ label, value }) => (
        <span key={label}>
          {label} <span className="font-bold text-strong">{formatGrouped(value)}</span>
        </span>
      ))}
      <span className="font-bold">
        <RatingChange change={last.rating - first.rating} />
      </span>
    </div>
  )
}

function hasLine(line: ChartLine | undefined): line is ChartLine {
  return line !== undefined && line.points.length > 1
}

// the lines of 1v1 are seasons, and what was played lately is on the newest
function isOnLine(run: LadderRun, line: ChartLine): boolean {
  return line.isCurrent && (run.mode === '1v1' || run.lineId === line.id)
}

function PlotOrNote({ line, litRun }: { line: ChartLine | undefined; litRun: LadderRun | null }) {
  if (!hasLine(line)) {
    return (
      <p className={`flex items-center justify-center border-b border-line/70 text-sm text-soft ${plotHeight}`}>
        The line starts after the next ranked games.
      </p>
    )
  }

  return (
    <RatingChart
      label={`Rating of ${line.title}, from ${line.points[0].rating} to ${lastPoint(line.points).rating}`}
      points={line.points}
      litSpan={litRun && isOnLine(litRun, line) ? litRun : null}
      heightClass={plotHeight}
    />
  )
}

function useLinePick(lines: LinesByMode) {
  const modes = chartModes.filter((mode) => lines[mode].length > 0)
  const [mode, setMode] = useState<ChartMode>(modes.find((each) => lines[each].some(hasLine)) ?? modes[0] ?? '1v1')
  const [pickedIds, setPickedIds] = useState<Partial<Record<ChartMode, string>>>({})
  const shown = lines[mode]
  const line = shown.find(({ id }) => id === pickedIds[mode]) ?? shown[0]

  return {
    modes,
    mode,
    setMode,
    shown,
    line,
    pickLine: (id: string, ofMode = mode) => {
      setMode(ofMode)
      setPickedIds({ ...pickedIds, [ofMode]: id })
    },
  }
}

type RatingHistoryProps = {
  playerId: number
  history: HistoryPoint[]
  seasonStarts: SeasonStartContract[]
  ladders: Ladder[]
  matches: MatchSummaryContract[]
  loadedAt: string
}

export function RatingHistory({ playerId, history, seasonStarts, ladders, matches, loadedAt }: RatingHistoryProps) {
  const lines = useMemo(() => linesByMode(history, seasonStarts, ladders), [history, seasonStarts, ladders])
  const rows = useMemo(() => recentRows(ladders, matches, playerId), [ladders, matches, playerId])
  const { modes, mode, setMode, shown, line, pickLine } = useLinePick(lines)
  const [pointedRun, setPointedRun] = useState<LadderRun | null>(null)
  const [pickedRun, setPickedRun] = useState<LadderRun | null>(null)

  if (modes.length === 0 && rows.timed.length + rows.untimed.length === 0) {
    return null
  }

  // a phone has no pointing, so a picked one stays lit
  function pickRun(run: LadderRun) {
    setPickedRun(run === pickedRun ? null : run)

    const lineOfRun = lines[run.mode].find((each) => isOnLine(run, each))

    if (lineOfRun) {
      pickLine(lineOfRun.id, run.mode)
    }
  }

  const totals = hasLine(line) ? <LineTotals line={line} /> : undefined

  return (
    <section aria-labelledby="rating-history">
      <MobileCollapse
        title="History"
        titleId="rating-history"
        titleClassName={sectionTitle}
        summary={
          modes.length > 1 && (
            <Choices
              label="Ranked mode"
              value={mode}
              options={modes.map((value) => ({ value, label: modeNames[value] }))}
              onChange={(value) => {
                setPickedRun(null)
                setMode(value)
              }}
              hinted={pointedRun?.mode}
            />
          )
        }
        headerEnd={totals && <div className="flex h-9 items-center max-sm:hidden">{totals}</div>}
        isHeaderEndHiddenWhenClosed
      >
        {shown.length > 0 && (
          <LineTiles
            lines={shown}
            restLabel={restLabels[mode]}
            selectedId={line?.id ?? ''}
            onSelect={(id) => {
              setPickedRun(null)
              pickLine(id)
            }}
          />
        )}
        {totals && <div className="mt-2 sm:hidden">{totals}</div>}
        <div className="mt-3 grid gap-x-8 gap-y-3 md:grid-cols-[minmax(0,1.5fr)_minmax(14rem,1fr)] xl:grid-cols-[minmax(0,1.9fr)_minmax(14rem,1fr)]">
          <PlotOrNote line={line} litRun={pointedRun ?? pickedRun} />
          <RecentMatches
            rows={rows}
            pickedRun={pickedRun}
            loadedAt={loadedAt}
            onPoint={setPointedRun}
            onPick={pickRun}
          />
        </div>
      </MobileCollapse>
    </section>
  )
}
