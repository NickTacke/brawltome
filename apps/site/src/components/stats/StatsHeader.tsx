import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

export const statsViews = ['ranks', 'legends', 'weapons', 'records'] as const
export type StatsView = (typeof statsViews)[number]

const labels: Record<StatsView, string> = { ranks: 'Ranks', legends: 'Legends', weapons: 'Weapons', records: 'Records' }

export function StatsHeader({ view, note, filters }: { view: StatsView; note: string; filters?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="pr-11 text-3xl font-bold tracking-tight text-strong sm:text-5xl md:pr-0">Statistics</h1>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <nav aria-label="Statistics" className="flex gap-6">
          {statsViews.map((name) => (
            <Link
              key={name}
              to="/stats"
              search={name === 'ranks' ? {} : { view: name }}
              aria-current={name === view ? 'page' : undefined}
              className={`text-xl font-bold transition-colors ${name === view ? 'text-strong' : 'text-soft hover:text-text'}`}
            >
              {labels[name]}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <span className="text-sm text-soft">{note}</span>
          {filters}
        </div>
      </div>
    </div>
  )
}
