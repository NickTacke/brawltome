import type { ListMatch } from '../matches-model'
import { playedAtOf } from './played-at'

// `to` is null for a single match, whose length stands on its line
export type SessionHours = { from: Date; to: Date | null }

// from the start of the first match to the end of the last, of those somebody knows the time of
export function sessionHoursOf(matches: ListMatch[]): SessionHours | null {
  const startsMs: number[] = []
  const endsMs: number[] = []

  for (const match of matches) {
    const playedAt = playedAtOf(match)

    if (playedAt !== null) {
      startsMs.push(Date.parse(playedAt) - match.durationMs)
      endsMs.push(Date.parse(playedAt))
    }
  }

  if (startsMs.length === 0) {
    return null
  }

  return { from: new Date(Math.min(...startsMs)), to: matches.length > 1 ? new Date(Math.max(...endsMs)) : null }
}

type HourStyle = { isTwelveHour: boolean; timeZone?: string }

// `21:07 – 22:40`, or `9:07 PM – 10:40 PM`. without a time zone it is the visitor's
export function hoursText({ from, to }: SessionHours, { isTwelveHour, timeZone }: HourStyle): string {
  const format = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: isTwelveHour ? 'h12' : 'h23',
    ...(timeZone ? { timeZone } : {}),
  })

  // as a range it would name the day of both on a night past midnight
  return to ? `${format.format(from)} – ${format.format(to)}` : format.format(from)
}
