import { patchLabel, playedAtOf } from './played-at'
import { sessionLabel } from './session-label'
import type { Session } from './sessions'

const spokenDays = new Set(['Tonight', 'Today', 'Last night', 'Yesterday'])

// `Earlier tonight`, `Earlier on Saturday`, `Earlier on 12 Dec`
function earlier(label: string): string {
  return spokenDays.has(label) ? `Earlier ${label.toLowerCase()}` : `Earlier on ${label}`
}

// named by the oldest match with a time. two sessions on one day would carry one name; the older of them says so
export function sessionLabelsOf(sessions: Session[], now: Date, offsetMinutes: number): string[] {
  const taken = new Set<string>()

  return sessions.map(({ matches }) => {
    const oldestPlayedAt = matches.map(playedAtOf).findLast((playedAt) => playedAt !== null)

    if (!oldestPlayedAt) {
      return matches[0] ? patchLabel(matches[0]) : ''
    }

    const label = sessionLabel(new Date(oldestPlayedAt), now, offsetMinutes)

    if (taken.has(label)) {
      return earlier(label)
    }

    taken.add(label)

    return label
  })
}
