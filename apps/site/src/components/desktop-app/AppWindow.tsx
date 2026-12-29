import type { ReactNode } from 'react'
import { useState } from 'react'
import { rankBanner } from '../player/player-format'
import { bannerStyle, Dot, Elo, Portrait, StatLabel, signedChange, u } from './card-parts'
import { SpotPicker } from './SpotPicker'
import type { Spot } from './spots'
import type { WindowRow, WindowState } from './window-state'

// the app's own window as apps/desktop/ui/window draws it, 400 by 620 of the app's pixels

function TitleBar() {
  return (
    <span className="relative z-2 flex shrink-0 items-center" style={{ height: u(36), paddingLeft: u(128) }}>
      <img src="/favicon.png" alt="" style={{ width: u(16), height: u(16) }} />
      <span className="flex-1 font-semibold text-soft" style={{ marginLeft: u(8), fontSize: u(12) }}>
        BrawlTome
      </span>
      {['M0 5.5h10', 'M0.5 0.5l9 9M9.5 0.5l-9 9'].map((path) => (
        <span key={path} className="grid place-items-center text-soft" style={{ width: u(46), height: u(36) }}>
          <svg
            viewBox="0 0 10 10"
            aria-hidden="true"
            className="fill-none stroke-current stroke-1"
            style={{ width: u(10) }}
          >
            <path d={path} />
          </svg>
        </span>
      ))}
    </span>
  )
}

function Today({ wins, losses, change }: Pick<WindowState, 'wins' | 'losses' | 'change'>) {
  return (
    <span
      className="font-semibold whitespace-nowrap text-soft tabular-nums [&_b]:font-extrabold"
      style={{ marginTop: u(10), fontSize: u(13), lineHeight: u(18) }}
    >
      Today
      <Dot />
      <b className="text-record-win">{wins}W</b> <b className="text-record-loss">{losses}L</b>
      <Dot />
      <b className={change < 0 ? 'text-record-loss' : 'text-record-win'}>{signedChange(change)}</b>
    </span>
  )
}

function Standing({ state }: { state: WindowState }) {
  return (
    <span
      className="flex shrink-0 flex-col items-start"
      style={{ minHeight: u(148), padding: `${u(2)} ${u(18)} 0 ${u(128)}` }}
    >
      <span className="max-w-full truncate font-bold text-strong" style={{ fontSize: u(17), lineHeight: u(22) }}>
        {state.name}
      </span>
      <span
        className="font-semibold whitespace-nowrap text-soft"
        style={{ marginTop: u(2), fontSize: u(13), lineHeight: u(18) }}
      >
        {state.tier}
        <Dot />
        1v1
      </span>
      <span className="flex flex-col" style={{ gap: u(4), marginTop: u(12) }}>
        <Elo>{state.rating}</Elo>
        <StatLabel>Elo</StatLabel>
      </span>
      <Today wins={state.wins} losses={state.losses} change={state.change} />
    </span>
  )
}

function StatusLine() {
  return (
    <span
      className="flex shrink-0 items-center bg-[color-mix(in_oklab,var(--color-ink)_86%,black)] font-semibold"
      style={{
        minHeight: u(36),
        marginInline: u(12),
        padding: `${u(7)} ${u(12)}`,
        borderRadius: u(6),
        fontSize: u(13),
      }}
    >
      <span className="text-record-win">Ready</span>
      <span className="font-medium text-soft" style={{ marginLeft: u(6), fontSize: u(12) }}>
        Brawlhalla 11.02
      </span>
    </span>
  )
}

const tags = { won: 'bg-record-win/14 text-record-win', lost: 'bg-record-loss/14 text-record-loss' } as const

function ResultTag({ isWin }: { isWin: boolean }) {
  return (
    <span
      className={`grid place-items-center font-black ${tags[isWin ? 'won' : 'lost']}`}
      style={{ height: u(22), borderRadius: u(4), fontSize: u(12) }}
    >
      {isWin ? 'W' : 'L'}
    </span>
  )
}

function RowChange({ change }: { change: number }) {
  return (
    <span className={`text-right font-extrabold tabular-nums ${change < 0 ? 'text-record-loss' : 'text-record-win'}`}>
      {signedChange(change)}
    </span>
  )
}

function MatchRow({ row }: { row: WindowRow }) {
  return (
    <span
      data-match
      className="grid items-center"
      style={{
        gridTemplateColumns: `${u(22)} ${u(30)} 1fr auto ${u(34)}`,
        gap: u(10),
        height: u(42),
        paddingInline: u(12),
        fontSize: u(14),
      }}
    >
      {row.result === null ? <span /> : <ResultTag isWin={row.result.isWin} />}
      <Portrait legend={row.legend} size="row" />
      <span className="truncate font-bold text-strong">
        {row.names}
        {row.is2v2 ? (
          <small className="font-bold text-soft/80" style={{ marginLeft: u(6), fontSize: u(11) }}>
            2v2
          </small>
        ) : null}
      </span>
      {row.result === null ? <span /> : <RowChange change={row.result.change} />}
      <span className="text-right font-medium text-soft tabular-nums" style={{ fontSize: u(12) }}>
        {row.minutesAgo === 0 ? 'now' : `${row.minutesAgo}m`}
      </span>
    </span>
  )
}

function Setting({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="flex items-center justify-between font-semibold" style={{ fontSize: u(13) }}>
      {label}
      {children}
    </span>
  )
}

function StartSwitch() {
  const [isOn, setIsOn] = useState(true)

  return (
    <button
      type="button"
      role="switch"
      aria-label="Start with Windows"
      aria-checked={isOn}
      onClick={() => setIsOn(!isOn)}
      className={`cursor-pointer ${isOn ? 'border-transparent bg-primary bg-origin-border' : 'border-soft/70'}`}
      style={{ width: u(40), height: u(20), padding: u(3), borderWidth: u(1), borderRadius: u(10) }}
    >
      <span
        className={`block rounded-full transition-[margin] ${isOn ? 'bg-ink' : 'bg-soft'}`}
        style={{ width: u(12), height: u(12), marginLeft: isOn ? u(20) : 0 }}
      />
    </button>
  )
}

type SettingsProps = { spot: Spot; onSpot: (spot: Spot) => void }

function Settings({ spot, onSpot }: SettingsProps) {
  return (
    <span
      className="flex shrink-0 flex-col border-t border-line/60"
      style={{ gap: u(12), marginInline: u(12), padding: `${u(14)} ${u(10)} ${u(16)} ${u(12)}` }}
    >
      <Setting label="Start with Windows">
        <StartSwitch />
      </Setting>
      <Setting label="Overlay spot">
        <SpotPicker spot={spot} onSpot={onSpot} />
      </Setting>
    </span>
  )
}

function RecentMatches({ rows }: { rows: WindowRow[] }) {
  return (
    <span className="block flex-1 font-bold text-strong" style={{ fontSize: u(13) }}>
      <span className="block" style={{ margin: `${u(16)} ${u(20)} ${u(6)}` }}>
        Recent matches
      </span>
      <span className="block font-normal" style={{ paddingInline: u(8) }}>
        {rows.map((row) => (
          <MatchRow key={row.key} row={row} />
        ))}
      </span>
    </span>
  )
}

function UsageLine() {
  return (
    <span
      className="shrink-0 font-medium whitespace-nowrap text-soft tabular-nums"
      style={{ margin: `${u(6)} ${u(20)} ${u(12)}`, fontSize: u(12), lineHeight: u(16) }}
    >
      Last match
      <Dot />
      0.02% CPU
      <Dot />
      92 MB
      <Dot />1 request
    </span>
  )
}

type WindowProps = SettingsProps & { state: WindowState }

export function AppWindow({ state, spot, onSpot }: WindowProps) {
  return (
    <div
      data-app-window
      className="relative flex flex-col border-line/90 bg-ink text-text"
      style={{ width: u(400), height: u(620), borderWidth: u(1), borderRadius: u(8) }}
    >
      <img
        key={state.tier}
        src={rankBanner(state.tier)}
        alt=""
        className={`absolute top-0 z-1 ${bannerStyle}`}
        style={{ left: u(16), width: u(96) }}
      />
      <TitleBar />
      <Standing state={state} />
      <StatusLine />
      <RecentMatches rows={state.rows} />
      <UsageLine />
      <Settings spot={spot} onSpot={onSpot} />
    </div>
  )
}
