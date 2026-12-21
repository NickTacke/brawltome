import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { SectionHead } from './SectionHead'
import type { LegendStats, RegionChoice } from './stats-data'
import { isChangeClear, legendShare, pickRegion, shareChange, stats } from './stats-data'

const rowsPerSide = 5
const widestShare = 0.06

function hundredths(share: number): string {
  return (share * 100).toFixed(1)
}

type MoverRowProps = { legend: LegendStats; region: RegionChoice; widest: number; onSelect: (key: string) => void }

function MoverRow({ legend, region, widest, onSelect }: MoverRowProps) {
  const now = legendShare(legend, region)
  const { last } = legend.lastSeason[region]
  const isUp = now > last
  const position = (share: number) => (Math.min(share, widest) / widest) * 100

  return (
    <button
      type="button"
      onClick={() => onSelect(legend.key)}
      className="group grid h-[2.375rem] w-full grid-cols-[2rem_8.25rem_minmax(0,1fr)_5.5rem] items-center gap-x-3 text-left text-sm"
    >
      <img src={legendAvatarUrl(legend.key)} alt="" className="size-8 rounded-[0.25rem] bg-raised object-cover" />
      <span className="truncate font-semibold text-text group-hover:text-strong">{legend.name}</span>
      <span className="relative h-2">
        <span
          className={`absolute inset-y-0 rounded-[0.125rem] ${isUp ? 'bg-emerald-500/80' : 'bg-red-500/75'}`}
          style={{
            left: `${position(Math.min(now, last))}%`,
            width: `${position(Math.max(now, last)) - position(Math.min(now, last))}%`,
          }}
        />
        <span className="absolute -inset-y-1 w-0.5 bg-strong" style={{ left: `calc(${position(now)}% - 0.0625rem)` }} />
      </span>
      <span className="numeric text-right text-soft">
        {hundredths(last)} → <span className="font-bold text-strong">{hundredths(now)}%</span>
      </span>
    </button>
  )
}

export function Movers({ region, onSelect }: { region: RegionChoice; onSelect: (key: string) => void }) {
  const shown = pickRegion(region)

  const moved = stats.legends
    .filter((legend) => isChangeClear(legend, shown))
    .sort((left, right) => shareChange(right, shown) - shareChange(left, shown))

  const up = moved.filter((legend) => shareChange(legend, shown) > 0).slice(0, rowsPerSide)
  const down = moved.filter((legend) => shareChange(legend, shown) < 0).slice(-rowsPerSide)
  const shares = [...up, ...down].flatMap((legend) => [legendShare(legend, shown), legend.lastSeason[shown].last])
  const widest = Math.max(...shares, widestShare / 2)

  return (
    <section>
      <SectionHead title="Up and down">Pick rate since Season {stats.season - 1}</SectionHead>
      <div className="mt-2 divide-y divide-line/50">
        {[...up, ...down].map((legend) => (
          <MoverRow key={legend.key} legend={legend} region={shown} widest={widest} onSelect={onSelect} />
        ))}
      </div>
    </section>
  )
}
