import type { ApiUsageContract } from '@brawltome/contracts'
import { formatDay, formatWhole } from '../../lib'

const areaNames: Record<ApiUsageContract['area'], string> = { replays: 'Replays' }

type DailyUse = ApiUsageContract['recentDays'][number]

function DayBar({ day, used, busiest, isToday }: DailyUse & { busiest: number; isToday: boolean }) {
  const height = used === 0 ? '0.0625rem' : `max(0.1875rem, ${(used / busiest) * 100}%)`

  return (
    // the whole column answers to the pointer, also over a low bar
    <span title={`${formatDay(day)}: ${formatWhole(used)}`} className="group/day flex h-full flex-1 items-end">
      <span
        className={`w-full rounded-t-[0.0625rem] transition-colors ${isToday ? 'bg-strong' : 'bg-soft/40 group-hover/day:bg-soft/80'}`}
        style={{ height }}
      />
    </span>
  )
}

// what all keys of the account used together, as the last row of their list. the last bar is today
export function ApiUsage({ usage }: { usage: ApiUsageContract }) {
  const { area, dailyLimit, recentDays } = usage
  const usedToday = recentDays.at(-1)?.used ?? 0
  const busiest = Math.max(1, ...recentDays.map(({ used }) => used))
  const usedInAll = recentDays.reduce((total, { used }) => total + used, 0)
  const chartLabel = `${areaNames[area]} in the last ${recentDays.length} days: ${formatWhole(usedInAll)}`

  return (
    <div className="flex h-14 items-center gap-4 border-t border-line/40 sm:h-12">
      <h3 className="font-semibold text-strong sm:w-40 sm:shrink-0">{areaNames[area]}</h3>
      <div role="img" aria-label={chartLabel} className="flex h-7 min-w-0 flex-1 gap-0.5">
        {recentDays.map((dailyUse, index) => (
          <DayBar key={dailyUse.day} {...dailyUse} busiest={busiest} isToday={index === recentDays.length - 1} />
        ))}
      </div>
      <span className="numeric text-sm whitespace-nowrap text-soft">
        <span className="text-lg font-bold text-strong">{formatWhole(usedToday)}</span> / {formatWhole(dailyLimit)}{' '}
        today
      </span>
    </div>
  )
}
