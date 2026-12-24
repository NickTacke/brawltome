import type { ListMatch } from '../matches-model'
import { HeadNote } from './HeadNote'
import { patchLabel } from './played-at'
import type { SessionHours } from './session-hours'
import { hoursText, sessionHoursOf } from './session-hours'
import { sessionLabel } from './session-label'
import type { VisitorClock } from './use-visitor-clock'

// empty until the visitor's clock is known, so nothing moves when it is
function Hours({ hours, isTwelveHour }: { hours: SessionHours; isTwelveHour: boolean | null }) {
  return <HeadNote>{isTwelveHour === null ? null : hoursText(hours, { isTwelveHour })}</HeadNote>
}

type SessionTitleProps = {
  matches: ListMatch[]
  // false while a match behind Show more may have begun it
  isWhole: boolean
  now: Date
  clock: VisitorClock
}

// the day of a session and its hours, which tell two of one day apart. its patch when nobody knows
export function SessionTitle({ matches, isWhole, now, clock }: SessionTitleProps) {
  const hours = sessionHoursOf(matches)

  if (!hours) {
    return matches[0] ? patchLabel(matches[0]) : null
  }

  return (
    <span className="flex min-w-0 items-baseline gap-x-3 max-md:flex-col">
      <span className="truncate">{sessionLabel(hours.from, now, clock.offsetMinutes)}</span>
      {isWhole ? <Hours hours={hours} isTwelveHour={clock.isTwelveHour} /> : null}
    </span>
  )
}
