import type { MatchDetailContract } from '@brawltome/contracts'
import { useState } from 'react'
import { formatDay } from '../../../../lib'
import { shortAgo } from '../../../matches/list/match-row-model'
import { patchLabel, playedAtOf } from '../../../matches/list/played-at'
import { hoursText } from '../../../matches/list/session-hours'
import type { VisitorClock } from '../../../matches/list/use-visitor-clock'
import { useVisitorClock } from '../../../matches/list/use-visitor-clock'

// `25 Dec 2026, 21:07` on the visitor's clock, which only their browser knows
export function exactTimeOf(playedAt: string, { offsetMinutesAt, isTwelveHour }: VisitorClock): string | undefined {
  if (isTwelveHour === null) {
    return undefined
  }

  const at = new Date(playedAt)
  const onTheirClock = new Date(at.getTime() - offsetMinutesAt(at) * 60_000)

  return `${formatDay(onTheirClock.toISOString())}, ${hoursText({ from: onTheirClock, to: null }, { isTwelveHour, timeZone: 'UTC' })}`
}

// how long ago, or the patch when nobody knows, as the match's row in a list has it
export function PlayedWhen({ match }: { match: MatchDetailContract }) {
  const clock = useVisitorClock()
  const [now] = useState(() => new Date())

  // an api from before the match page got its times
  if (match.playedAt === undefined) {
    return null
  }

  const playedAt = playedAtOf(match)

  if (playedAt === null) {
    // the names beside it need the room more in a narrow window
    return <span className="@max-[48rem]:hidden"> · {patchLabel(match)}</span>
  }

  return (
    <>
      {' · '}
      {/* the server may have written it a minute before the page woke up */}
      <time dateTime={playedAt} title={exactTimeOf(playedAt, clock)} suppressHydrationWarning>
        {shortAgo(playedAt, now)}
      </time>
    </>
  )
}
