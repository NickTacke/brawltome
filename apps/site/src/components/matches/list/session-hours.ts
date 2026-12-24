import type { ListMatch } from '../matches-model'
import { playedAtOf } from './played-at'

export type SessionHours = { from: Date; to: Date }

// from the start of its first match to the end of its last, of the matches somebody knows the time of. those come the
// newest first, by when each ended
export function sessionHoursOf(matches: ListMatch[]): SessionHours | null {
  const timed = matches.filter((match) => playedAtOf(match) !== null)
  const [last, first] = [timed[0], timed.at(-1)]
  const lastEndedAt = last && playedAtOf(last)
  const firstEndedAt = first && playedAtOf(first)

  if (!lastEndedAt || !firstEndedAt) {
    return null
  }

  return { from: new Date(Date.parse(firstEndedAt) - first.durationMs), to: new Date(lastEndedAt) }
}

type Clock = { isTwelveHour: boolean; timeZone?: string }

// `21:07 – 22:40`, or `9:07 PM – 10:40 PM`. without a time zone it is the visitor's
export function hoursText({ from, to }: SessionHours, { isTwelveHour, timeZone }: Clock): string {
  const format = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: isTwelveHour ? 'h12' : 'h23',
    ...(timeZone ? { timeZone } : {}),
  })

  // as a range it would name the day of both on a night past midnight
  return `${format.format(from)} – ${format.format(to)}`
}
