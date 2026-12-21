import { smallCaps } from './player-styles'

export function WinBar({ wins, games }: { wins: number; games: number }) {
  const percent = games > 0 ? (wins / games) * 100 : 0

  return (
    <div data-winbar className="flex h-2 w-full gap-0.5" role="img" aria-label={`Won ${wins} of ${games}`}>
      <div className="rounded-l-full bg-record-win/85" style={{ width: `${percent}%` }} />
      <div className="flex-1 rounded-r-full bg-record-loss/70" />
    </div>
  )
}

export function WinRateLabel() {
  return <span className={`font-sans ${smallCaps} text-soft/75`}>Win rate:</span>
}
