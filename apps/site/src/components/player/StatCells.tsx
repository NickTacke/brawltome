import type { ReactNode } from 'react'
import { statLabel } from './player-styles'

export function CardStat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className={statLabel}>{label}</div>
      <div className="mt-0.5 truncate numeric text-sm font-bold text-strong">{children}</div>
    </div>
  )
}

// what a click on the thing under the card does
export function CardHint({ children }: { children: ReactNode }) {
  return <span className="mt-2.5 block border-t border-line/50 pt-2 text-center text-xs text-soft/60">{children}</span>
}

export function DetailStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs font-semibold text-soft">{label}</div>
      <div className="mt-0.5 numeric font-semibold text-strong">{value}</div>
    </div>
  )
}
