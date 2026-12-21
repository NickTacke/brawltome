import { useState } from 'react'
import { formatGrouped } from '../player/player-format'
import { smallCaps } from '../player/player-styles'
import { regionOption } from '../regions'
import { playersFrom, sum } from './ladder'
import type { RankedRegion } from './regions'
import { statsRegions } from './regions'
import { SectionHead } from './SectionHead'
import type { RegionChoice } from './stats-data'
import { stats } from './stats-data'
import { useLocalHour } from './use-local-hour'

const hoursPerDay = 24
const diamondRating = 2000
const rowColumns =
  'grid grid-cols-[6rem_minmax(0,1fr)_3.75rem_3.75rem_3.25rem] gap-x-3 max-sm:grid-cols-[2.25rem_minmax(0,1fr)_3.25rem_3.75rem]'
const hourLabels = [0, 6, 12, 18]

type HoveredHour = { region: RankedRegion; hour: number; games: number }

function clockTime(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`
}

// games by the visitor's own hours, from midnight on
function localHours(region: RankedRegion, offsetHours: number): number[] {
  const byUtcHour = stats.hours[region]

  return byUtcHour.map((_, hour) => byUtcHour[(hour - offsetHours + 2 * hoursPerDay) % hoursPerDay] ?? 0)
}

const regionRows = statsRegions
  .map((region) => ({
    region,
    players: sum(stats.modes['1v1'][region].players),
    diamonds: playersFrom(stats.modes['1v1'][region], diamondRating),
    top100: stats.top100[region],
  }))
  .sort((left, right) => right.players - left.players)

type HourBarsProps = {
  hours: number[]
  currentHour: number | null
  onHover: (hour: number) => void
}

function HourBars({ hours, currentHour, onHover }: HourBarsProps) {
  const busiest = Math.max(...hours, 1)

  return (
    <span className="flex h-6 items-end gap-px">
      {hours.map((games, hour) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: the index is the hour
          key={hour}
          onMouseEnter={() => onHover(hour)}
          className="flex h-full flex-1 items-end"
        >
          <span
            className={`w-full rounded-t-[0.0625rem] ${hour === currentHour ? 'bg-strong' : 'bg-primary/60'}`}
            style={{ height: `${Math.max(4, (games / busiest) * 100)}%` }}
          />
        </span>
      ))}
    </span>
  )
}

export function RegionClock({ region, onRegion }: { region: RegionChoice; onRegion: (region: RegionChoice) => void }) {
  const { offsetHours, currentHour } = useLocalHour()
  const [hovered, setHovered] = useState<HoveredHour | null>(null)

  return (
    <section>
      <SectionHead title="Busiest hours">
        {hovered
          ? `${regionOption(hovered.region)?.label}, ${clockTime(hovered.hour)}, ${formatGrouped(hovered.games)} games`
          : 'Last 24 hours, top 1,000 players, your time'}
      </SectionHead>
      <div className={`${rowColumns} ${smallCaps} mt-2 pb-1.5 text-soft`}>
        <span />
        <span className="relative h-4">
          {hourLabels.map((hour) => (
            <span key={hour} className="numeric absolute" style={{ left: `${(hour / hoursPerDay) * 100}%` }}>
              {String(hour).padStart(2, '0')}
            </span>
          ))}
        </span>
        <span className="text-right">Players</span>
        <span className="text-right">Diamond</span>
        <span className="text-right max-sm:hidden">Top 100</span>
      </div>
      <div className="divide-y divide-line/50 border-t border-line/50" onMouseLeave={() => setHovered(null)}>
        {regionRows.map((row) => {
          const hours = localHours(row.region, offsetHours)
          const isShown = region === 'all' || region === row.region

          return (
            <button
              key={row.region}
              type="button"
              aria-pressed={region === row.region}
              onClick={() => onRegion(region === row.region ? 'all' : row.region)}
              className={`${rowColumns} numeric h-[2.125rem] w-full items-center text-left text-sm transition-opacity ${isShown ? '' : 'opacity-40 hover:opacity-100'}`}
            >
              <span className="flex items-center gap-2.5 font-semibold text-text">
                {regionOption(row.region)?.flag}
                <span className="max-sm:hidden">{row.region}</span>
              </span>
              <HourBars
                hours={hours}
                currentHour={currentHour}
                onHover={(hour) => setHovered({ region: row.region, hour, games: hours[hour] ?? 0 })}
              />
              <span className="text-right font-bold text-strong">{formatGrouped(row.players)}</span>
              <span className="text-right text-text">{formatGrouped(row.diamonds)}</span>
              <span className="text-right text-text max-sm:hidden">{formatGrouped(row.top100)}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
