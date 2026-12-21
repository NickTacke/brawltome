import { useState } from 'react'
import { formatGrouped } from '../player/player-format'
import { regionOption } from '../regions'
import { busiestStretch, hoursPerDay, toLocalHours } from './busiest-hours'
import type { RankedRegion } from './regions'
import { StatsSection } from './StatsSection'
import type { RegionChoice } from './stats-data'
import { regionsBySize, stats } from './stats-data'
import { useLocalHour } from './use-local-hour'

const hoursPerLabel = 3
const faintestCell = 0.06

const rowColumns = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 sm:grid-cols-[8.5rem_minmax(0,1fr)_6.5rem]'
const cellColumns = 'grid grid-cols-[repeat(24,minmax(0,1fr))] gap-0.5 max-sm:col-span-2 max-sm:row-start-2'

function clockTime(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`
}

type HourCellProps = { hour: number; games: number; heat: number; isNow: boolean }

function HourCell({ hour, games, heat, isNow }: HourCellProps) {
  const [isHovered, setIsHovered] = useState(false)

  return (
    <div
      className={`relative h-6 rounded-[0.1875rem] max-sm:h-4 ${isNow ? 'ring-1 ring-strong/70' : ''}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="size-full rounded-[0.1875rem] bg-primary" style={{ opacity: Math.max(heat, faintestCell) }} />
      {isHovered && (
        <div className="numeric pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 -translate-x-1/2 rounded-control border border-line bg-ink px-2 py-1 text-xs whitespace-nowrap text-soft">
          <span className="font-bold text-strong">{clockTime(hour)}</span> {formatGrouped(games)} games
        </div>
      )}
    </div>
  )
}

type RegionRowProps = { region: RankedRegion; offsetHours: number; currentHour: number | null; isFaded: boolean }

function RegionRow({ region, offsetHours, currentHour, isFaded }: RegionRowProps) {
  const hours = toLocalHours(stats.hours[region], offsetHours)
  const most = Math.max(...hours, 1)
  const { from, to } = busiestStretch(hours)

  return (
    <li className={`${rowColumns} gap-y-1.5 transition-opacity duration-200 ease-out ${isFaded ? 'opacity-35' : ''}`}>
      <span className="flex items-center gap-2.5 text-sm font-semibold whitespace-nowrap text-text">
        {regionOption(region)?.flag}
        {regionOption(region)?.label}
      </span>
      <div className={cellColumns} aria-hidden="true">
        {hours
          .map((games, hour) => ({ games, hour }))
          .map(({ games, hour }) => (
            <HourCell key={hour} hour={hour} games={games} heat={games / most} isNow={hour === currentHour} />
          ))}
      </div>
      <span className="numeric text-right text-sm font-bold whitespace-nowrap text-strong">
        {clockTime(from)}–{clockTime(to)}
      </span>
    </li>
  )
}

function hourLabel(hour: number, currentHour: number | null): string {
  if (hour === currentHour) {
    return 'Now'
  }

  // the word needs the room of its neighbours
  const isNextToNow = currentHour !== null && Math.abs(hour - currentHour) < hoursPerLabel - 1

  return hour % hoursPerLabel === 0 && !isNextToNow ? String(hour).padStart(2, '0') : ''
}

function HourAxis({ currentHour }: { currentHour: number | null }) {
  const hours = Array.from({ length: hoursPerDay }, (_, hour) => hour)

  return (
    <div className={`${rowColumns} mt-1.5`} aria-hidden="true">
      <span className="max-sm:hidden" />
      <div className={cellColumns}>
        {hours.map((hour) => (
          <span
            key={hour}
            className={`numeric flex justify-center text-[0.6875rem] whitespace-nowrap ${hour === currentHour ? 'font-bold text-strong' : 'text-soft'}`}
          >
            {hourLabel(hour, currentHour)}
          </span>
        ))}
      </div>
    </div>
  )
}

export function HoursSection({ region }: { region: RegionChoice }) {
  const { offsetHours, currentHour } = useLocalHour()

  return (
    <StatsSection id="hours" title="Busiest hours" note="Each region's top 1,000, last 24 hours, in your time">
      <ul className="flex flex-col gap-1 max-sm:gap-3">
        {regionsBySize.map(({ value }) =>
          value === 'all' ? null : (
            <RegionRow
              key={value}
              region={value}
              offsetHours={offsetHours}
              currentHour={currentHour}
              isFaded={region !== 'all' && region !== value}
            />
          ),
        )}
      </ul>
      <HourAxis currentHour={currentHour} />
    </StatsSection>
  )
}
