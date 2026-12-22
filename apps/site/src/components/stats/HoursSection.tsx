import type { HourlyGamesContract } from '@brawltome/contracts'
import { useState } from 'react'
import { formatGrouped } from '../player/player-format'
import { statLabel } from '../player/player-styles'
import { regionOption } from '../regions'
import type { HourGames } from './busiest-hours'
import { busiestStretch, busyStep, hoursPerDay, hourText, stretchText, toLocalHours } from './busiest-hours'
import { StatsSection } from './StatsSection'
import type { RankedRegion, RegionChoice, RegionOption } from './stats-regions'
import { useLocalHour } from './use-local-hour'

const hoursPerLabel = 3
const hoursPerPhoneLabel = 6
// hours that "now" and "yesterday" cover on the axis
const wordRoom = { before: 1, after: 3 }
const phoneWordRoom = { before: 2, after: 5 }
const stepColours = ['bg-primary/10', 'bg-primary/35', 'bg-primary/65', 'bg-primary'] as const

const unknownColour = 'border border-dashed border-line'

const rowColumns = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 sm:grid-cols-[8.5rem_minmax(0,1fr)_7.5rem]'
const cellColumns = 'grid grid-cols-[repeat(24,minmax(0,1fr))] gap-0.5 max-sm:col-span-2 max-sm:row-start-2'

type Clock = { offsetHours: number; currentHour: number | null; isTwelveHourClock: boolean }

function BusyKey() {
  return (
    <div className="flex items-center gap-2 text-xs text-soft" aria-hidden="true">
      Quiet
      <span className="flex gap-0.5">
        {stepColours.map((colour) => (
          <span key={colour} className={`size-3 rounded-[0.125rem] ${colour}`} />
        ))}
      </span>
      Busy
    </div>
  )
}

function gamesText(games: HourGames): string {
  return games === null ? 'not measured' : `${formatGrouped(games)} games by the top 1,000`
}

function hourColour(games: HourGames, most: number): string {
  return games === null ? unknownColour : stepColours[busyStep(games, most)]
}

type HourCellProps = {
  time: string
  games: HourGames
  colour: string
  isNow: boolean
  isAfterGap: boolean
  isMain: boolean
}

function HourCell({ time, games, colour, isNow, isAfterGap, isMain }: HourCellProps) {
  const [isHovered, setIsHovered] = useState(false)

  return (
    <div
      className={`relative rounded-[0.1875rem] ${colour} ${isMain ? 'h-9 max-sm:h-7' : 'h-5 max-sm:h-4'} ${isNow ? 'ring-1 ring-strong/70' : ''} ${isAfterGap ? 'ml-1.5 max-sm:ml-1' : ''}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {isHovered && (
        <div className="numeric pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 -translate-x-1/2 rounded-control border border-line bg-ink px-2 py-1 text-xs whitespace-nowrap text-soft">
          <span className="font-bold text-strong">{time}</span> {gamesText(games)}
        </div>
      )}
    </div>
  )
}

type RegionNameProps = { region: RankedRegion; isMain: boolean; hint?: string }

function RegionName({ region, isMain, hint }: RegionNameProps) {
  return (
    <span
      className={`flex items-center gap-2.5 whitespace-nowrap ${isMain ? 'font-bold text-strong' : 'text-sm font-semibold text-text'}`}
    >
      {regionOption(region)?.flag}
      <span>
        {regionOption(region)?.label}
        {hint && (
          <span className="block text-xs leading-tight font-normal text-soft max-sm:ml-2 max-sm:inline">{hint}</span>
        )}
      </span>
    </span>
  )
}

type RegionHours = HourlyGamesContract[number]
type RegionRowProps = { entry: RegionHours; clock: Clock; isMain?: boolean; hint?: string }

function RegionRow({ entry: { region, games: byUtcHour }, clock, isMain = false, hint }: RegionRowProps) {
  const games = toLocalHours(byUtcHour, clock.offsetHours)
  const hours = games.map((played, hour) => ({ games: played, hour }))
  const most = Math.max(...games.map((played) => played ?? 0))
  const busiest = busiestStretch(games)

  return (
    <li className={`${rowColumns} gap-y-1.5 ${isMain ? 'mb-3' : ''}`}>
      <RegionName region={region} isMain={isMain} hint={hint} />
      <div className={cellColumns} aria-hidden="true">
        {hours.map((entry) => (
          <HourCell
            key={entry.hour}
            time={hourText(entry.hour, clock.isTwelveHourClock)}
            games={entry.games}
            colour={hourColour(entry.games, most)}
            isNow={entry.hour === clock.currentHour}
            isAfterGap={isFirstOfYesterday(entry.hour, clock.currentHour)}
            isMain={isMain}
          />
        ))}
      </div>
      <span
        className={`numeric text-right font-bold whitespace-nowrap ${isMain ? 'text-lg leading-none text-strong' : 'text-sm text-text'}`}
      >
        {isMain && <span className="mr-2 text-xs font-normal text-soft sm:hidden">busiest</span>}
        {busiest ? stretchText(busiest, clock.isTwelveHourClock) : '–'}
      </span>
    </li>
  )
}

// later hours have not come yet today, so theirs are from the day before
function isFirstOfYesterday(hour: number, currentHour: number | null): boolean {
  return currentHour !== null && hour === currentHour + 1
}

function axisLabel(hour: number, { currentHour, isTwelveHourClock }: Clock): string {
  if (hour === currentHour) {
    return 'Now'
  }

  if (isFirstOfYesterday(hour, currentHour)) {
    return 'Yesterday'
  }

  return hour % hoursPerLabel === 0 && !isCrowded(hour, currentHour, wordRoom) ? hourText(hour, isTwelveHourClock) : ''
}

// both words need the room of their neighbours
function isCrowded(hour: number, currentHour: number | null, room: { before: number; after: number }): boolean {
  return currentHour !== null && hour >= currentHour - room.before && hour <= currentHour + room.after
}

function isOnPhoneAxis(hour: number, { currentHour }: Clock): boolean {
  if (isFirstOfYesterday(hour, currentHour)) {
    return hour <= hoursPerDay - phoneWordRoom.after
  }

  return hour === currentHour || (hour % hoursPerPhoneLabel === 0 && !isCrowded(hour, currentHour, phoneWordRoom))
}

function HourAxis({ clock }: { clock: Clock }) {
  const hours = Array.from({ length: hoursPerDay }, (_, hour) => hour)

  return (
    <div className={`${rowColumns} mb-1.5`} aria-hidden="true">
      <span className="max-sm:hidden" />
      <div className={`${cellColumns} max-sm:row-start-1`}>
        {hours.map((hour) => (
          <span
            key={hour}
            className={`numeric flex text-[0.6875rem] whitespace-nowrap max-sm:first:justify-start ${isFirstOfYesterday(hour, clock.currentHour) ? 'justify-start pl-1.5' : 'justify-center'} ${hour === clock.currentHour ? 'font-bold text-strong' : 'text-soft'}`}
          >
            <span className={isOnPhoneAxis(hour, clock) ? '' : 'max-sm:hidden'}>{axisLabel(hour, clock)}</span>
          </span>
        ))}
      </div>
      <span className={`${statLabel} text-right max-sm:hidden`}>Busiest</span>
    </div>
  )
}

type HoursSectionProps = { hours: HourlyGamesContract; regions: RegionOption[]; region: RegionChoice }

export function HoursSection({ hours, regions, region }: HoursSectionProps) {
  const clock = useLocalHour()
  const mainRegion: RankedRegion = region === 'all' ? clock.region : region
  const bySize = regions.flatMap(({ value }) => hours.find((entry) => entry.region === value) ?? [])
  const main = bySize.find((entry) => entry.region === mainRegion)
  const others = bySize.filter((entry) => entry !== main)

  return (
    <StatsSection
      id="hours"
      title="Busiest hours"
      note="Top 1,000 players per region, last 24 hours, in your time"
      controls={<BusyKey />}
    >
      {/* shown once the visitor's clock is known, so no row or label moves under their eyes */}
      <div className={`transition-opacity duration-200 ease-out ${clock.currentHour === null ? 'opacity-0' : ''}`}>
        <HourAxis clock={clock} />
        {!main && region !== 'all' && (
          <p className="mb-3 text-soft">No numbers from {regionOption(region)?.label} yet.</p>
        )}
        <ul className="flex flex-col gap-1.5 max-sm:gap-3">
          {main && <RegionRow entry={main} clock={clock} isMain hint={region === 'all' ? 'near you' : undefined} />}
          {others.map((entry) => (
            <RegionRow key={entry.region} entry={entry} clock={clock} />
          ))}
        </ul>
      </div>
    </StatsSection>
  )
}
