import { formatCompact } from '../player/player-format'
import { sum } from './ladder'
import { SectionHead } from './SectionHead'
import type { RegionChoice } from './stats-data'
import { gamesPlayedLabels, regionsIn, stats } from './stats-data'

const tallestBarRem = 5

export function GamesPlayed({ region }: { region: RegionChoice }) {
  const counts = gamesPlayedLabels.map((_, step) =>
    sum(regionsIn(region).map((key) => stats.gamesPlayed[key][step] ?? 0)),
  )

  const most = Math.max(...counts, 1)

  return (
    <section>
      <SectionHead title="Games so far">Ranked 1v1 players</SectionHead>
      <div className="mt-3 flex items-end gap-2">
        {gamesPlayedLabels.map((label, step) => (
          <div key={label} className="numeric min-w-0 flex-1 text-center text-xs text-soft">
            <span className="font-bold text-strong">{formatCompact(counts[step] ?? 0)}</span>
            <span
              className="mt-1 mb-1.5 block rounded-t-[0.1875rem] bg-primary/55"
              style={{ height: `${Math.max(0.125, ((counts[step] ?? 0) / most) * tallestBarRem)}rem` }}
            />
            {label}
          </div>
        ))}
      </div>
    </section>
  )
}
