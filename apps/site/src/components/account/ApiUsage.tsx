import type { ApiUsageContract } from '@brawltome/contracts'
import { formatDay, formatWhole } from '../../lib'

const areaNames: Record<ApiUsageContract['area'], string> = { replays: 'Replays' }

type DailyUse = ApiUsageContract['recentDays'][number]

function DayBar({ day, used, busiest, isToday }: DailyUse & { busiest: number; isToday: boolean }) {
  const height = used === 0 ? '0.125rem' : `max(0.25rem, ${(used / busiest) * 100}%)`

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

// what all keys of the account used together, the last bar is today
export function ApiUsage({ usage }: { usage: ApiUsageContract }) {
  const { area, dailyLimit, recentDays } = usage
  const usedToday = recentDays.at(-1)?.used ?? 0
  const busiest = Math.max(1, ...recentDays.map(({ used }) => used))

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold text-strong">{areaNames[area]}</h3>
        <span className="numeric text-sm text-soft">
          <span className="text-lg font-bold text-strong">{formatWhole(usedToday)}</span> / {formatWhole(dailyLimit)}{' '}
          today
        </span>
      </div>
      <div className="mt-2 flex h-14 gap-1 border-b border-line/70">
        {recentDays.map((dailyUse, index) => (
          <DayBar key={dailyUse.day} {...dailyUse} busiest={busiest} isToday={index === recentDays.length - 1} />
        ))}
      </div>
    </div>
  )
}
