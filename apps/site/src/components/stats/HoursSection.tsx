import { useState } from 'react'
import { formatGrouped } from '../player/player-format'
import { regionOption } from '../regions'
import { sum } from './ladder'
import type { RankedRegion } from './regions'
import { statsRegions } from './regions'
import { Headline, StatsSection } from './StatsSection'
import type { RegionChoice } from './stats-data'
import { stats } from './stats-data'
import { useLocalHour } from './use-local-hour'

const hoursPerDay = 24
const hoursPerLabel = 6
const hoursPerLabelLarge = 2

function clockTime(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`
}

// games by the visitor's own hours, from midnight on
function localHours(region: RankedRegion, offsetHours: number): number[] {
  const byUtcHour = stats.hours[region]

  return byUtcHour.map((_, hour) => byUtcHour[(hour - offsetHours + 2 * hoursPerDay) % hoursPerDay] ?? 0)
}

function peakHour(hours: number[]): number {
  return hours.indexOf(Math.max(...hours))
}

type HourBarsProps = { hours: number[]; currentHour: number | null; heightClass: string; labelEvery: number }

function HourBars({ hours, currentHour, heightClass, labelEvery }: HourBarsProps) {
  const [hovered, setHovered] = useState<number | null>(null)
  const busiest = Math.max(...hours, 1)
  const bars = hours.map((games, hour) => ({ hour, games }))

  return (
    <div className="flex gap-0.5" onMouseLeave={() => setHovered(null)}>
      {bars.map(({ hour, games }) => (
        <div key={hour} className="relative min-w-0 flex-1" onMouseEnter={() => setHovered(hour)}>
          <div className={`flex items-end ${heightClass}`}>
            <div
              className={`w-full rounded-t-[0.125rem] ${hour === currentHour ? 'bg-strong' : hour === hovered ? 'bg-primary' : 'bg-primary/55'}`}
              style={{ height: `${Math.max(3, (games / busiest) * 100)}%` }}
            />
          </div>
          <div className="numeric mt-1 h-4 text-[0.6875rem] whitespace-nowrap text-soft">
            {hour % labelEvery === 0 ? String(hour).padStart(2, '0') : ''}
          </div>
          {hour === hovered && (
            <div className="numeric pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 -translate-x-1/2 rounded-control border border-line bg-ink px-2 py-1 text-xs whitespace-nowrap text-soft">
              <span className="font-bold text-strong">{clockTime(hour)}</span> {formatGrouped(games)} games
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

type HoursSectionProps = { region: RegionChoice; onRegion: (region: RegionChoice) => void }

const regionsBySize = [...statsRegions].sort(
  (left, right) => sum(stats.modes['1v1'][right].players) - sum(stats.modes['1v1'][left].players),
)

function AllRegions({ onRegion }: { onRegion: (region: RegionChoice) => void }) {
  const { offsetHours, currentHour } = useLocalHour()

  return (
    <div className="grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
      {regionsBySize.map((region) => {
        const hours = localHours(region, offsetHours)

        return (
          <div key={region}>
            <div className="mb-2 flex items-center justify-between text-sm">
              <button
                type="button"
                onClick={() => onRegion(region)}
                className="flex items-center gap-2.5 font-semibold text-text hover:text-strong"
              >
                {regionOption(region)?.flag}
                {regionOption(region)?.label}
              </button>
              <span className="numeric text-soft">
                Peak <span className="font-bold text-strong">{clockTime(peakHour(hours))}</span>
              </span>
            </div>
            <HourBars hours={hours} currentHour={currentHour} heightClass="h-12" labelEvery={hoursPerLabel} />
          </div>
        )
      })}
    </div>
  )
}

function busiestRegion(offsetHours: number, hour: number): RankedRegion {
  const games = (region: RankedRegion) => localHours(region, offsetHours)[hour] ?? 0

  return statsRegions.reduce((busiest, region) => (games(region) > games(busiest) ? region : busiest))
}

export function HoursSection({ region, onRegion }: HoursSectionProps) {
  const { offsetHours, currentHour } = useLocalHour()
  const hours = region === 'all' ? null : localHours(region, offsetHours)
  const now = currentHour ?? 0

  const side = (
    <>
      {hours ? (
        <Headline note="busiest hour, in your time">{clockTime(peakHour(hours))}</Headline>
      ) : (
        <Headline note="most games around this hour">
          <span className="text-3xl">{regionOption(busiestRegion(offsetHours, now))?.label}</span>
        </Headline>
      )}
      <p className="mt-4 text-[0.8125rem] text-soft">
        Ranked 1v1 games of each region's top 1,000 over the last 24 hours. White is now.
      </p>
    </>
  )

  return (
    <StatsSection id="hours" title="Busiest hours" side={side}>
      {hours ? (
        <HourBars hours={hours} currentHour={currentHour} heightClass="h-40" labelEvery={hoursPerLabelLarge} />
      ) : (
        <AllRegions onRegion={onRegion} />
      )}
    </StatsSection>
  )
}
