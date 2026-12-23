import type { ApiUsageContract } from '@brawltome/contracts'
import { formatDay, formatDayAndMonth, formatWhole } from '../../lib'
import { statLabel } from '../player/player-styles'
import { plotInsetStyle } from './account-styles'

const areaNames: Record<ApiUsageContract['area'], string> = { replays: 'Replays' }
const dateLabelCount = 5

type DailyUse = ApiUsageContract['recentDays'][number]

function DayBar({ day, used, dailyLimit, isToday }: DailyUse & { dailyLimit: number; isToday: boolean }) {
  const height = used === 0 ? '0' : `max(0.1875rem, ${Math.min(used / dailyLimit, 1) * 100}%)`

  return (
    // the whole column answers to the pointer, also over a low bar
    <span title={`${formatDay(day)}: ${formatWhole(used)}`} className="group/day flex h-full flex-1 items-end">
      <span
        className={`w-full rounded-t-sm transition-colors ${isToday ? 'bg-strong' : 'bg-soft/35 group-hover/day:bg-soft/70'}`}
        style={{ height }}
      />
    </span>
  )
}

function LimitLines({ dailyLimit }: { dailyLimit: number }) {
  const axisLabelStyle = 'absolute -top-1.5 -left-12 w-10 text-right numeric text-[0.6875rem] leading-none text-soft/60'

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-soft/40">
        <span className={axisLabelStyle}>{formatWhole(dailyLimit)}</span>
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-line/20">
        <span className={axisLabelStyle}>{formatWhole(Math.round(dailyLimit / 2))}</span>
      </div>
    </>
  )
}

function shownDates(recentDays: DailyUse[]): string[] {
  const lastIndex = recentDays.length - 1
  const labelCount = Math.min(dateLabelCount, recentDays.length)

  return Array.from({ length: labelCount }, (_, index) => {
    const dayIndex = labelCount === 1 ? lastIndex : Math.round((lastIndex * index) / (labelCount - 1))

    return dayIndex === lastIndex ? 'Today' : formatDayAndMonth(Date.parse(recentDays[dayIndex]?.day ?? ''))
  })
}

// what all keys of the account used together, drawn against the daily limit. the last bar is today
export function ApiUsage({ usage }: { usage: ApiUsageContract }) {
  const { area, dailyLimit, recentDays } = usage
  const usedToday = recentDays.at(-1)?.used ?? 0

  return (
    <div>
      <div className={`flex h-11 items-center justify-between ${plotInsetStyle}`}>
        <h3 className={statLabel}>{areaNames[area]} a day</h3>
        <span className="numeric text-sm text-soft">
          <span className="text-lg font-bold text-strong">{formatWhole(usedToday)}</span> / {formatWhole(dailyLimit)}{' '}
          today
        </span>
      </div>
      <div className={`relative mt-3 h-20 border-b border-line/70 ${plotInsetStyle}`}>
        <LimitLines dailyLimit={dailyLimit} />
        <div className="flex h-full gap-1">
          {recentDays.map((dailyUse, index) => (
            <DayBar
              key={dailyUse.day}
              {...dailyUse}
              dailyLimit={dailyLimit}
              isToday={index === recentDays.length - 1}
            />
          ))}
        </div>
      </div>
      <div className={`mt-1.5 flex justify-between numeric text-xs text-soft ${plotInsetStyle}`}>
        {shownDates(recentDays).map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </div>
  )
}
