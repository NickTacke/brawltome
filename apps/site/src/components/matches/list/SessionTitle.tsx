import type { ListMatch } from '../matches-model'
import { patchLabel, playedAtOf } from './played-at'
import type { SessionHours } from './session-hours'
import { hoursText, sessionHoursOf } from './session-hours'
import { sessionLabel } from './session-label'
import type { VisitorClock } from './use-visitor-clock'

// by the oldest match with a time, so a night past midnight has the name of the day it began on
function dayOf(matches: ListMatch[], now: Date, offsetMinutes: number): string {
  const oldestPlayedAt = matches.map(playedAtOf).findLast((playedAt) => playedAt !== null)

  if (oldestPlayedAt) {
    return sessionLabel(new Date(oldestPlayedAt), now, offsetMinutes)
  }

  return matches[0] ? patchLabel(matches[0]) : ''
}

// empty until the visitor's clock is known, so nothing moves when it is
function Hours({ hours, isTwelveHour }: { hours: SessionHours; isTwelveHour: boolean | null }) {
  return (
    <span className="numeric min-h-5 text-sm font-normal whitespace-nowrap text-soft">
      {isTwelveHour === null ? null : hoursText(hours, { isTwelveHour })}
    </span>
  )
}

type SessionTitleProps = {
  matches: ListMatch[]
  // false while a match behind Show more may have begun it
  isWhole: boolean
  now: Date
  clock: VisitorClock
}

// the day of a session and its hours, which tell two of one day apart
export function SessionTitle({ matches, isWhole, now, clock }: SessionTitleProps) {
  const hours = isWhole ? sessionHoursOf(matches) : null

  return (
    <span className="flex min-w-0 items-baseline gap-x-3 max-md:flex-col">
      <span className="truncate">{dayOf(matches, now, clock.offsetMinutes)}</span>
      {hours ? <Hours hours={hours} isTwelveHour={clock.isTwelveHour} /> : null}
    </span>
  )
}
