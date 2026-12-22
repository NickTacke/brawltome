import { playedAtOf } from './played-at'
import { sessionLabel } from './session-label'
import type { Session } from './sessions'

const namedDays = new Set(['Tonight', 'Today', 'Last night', 'Yesterday'])

// two sessions on one day would carry one name; the older of them says so
export function sessionLabelsOf(sessions: Session[], now: Date, offsetMinutes: number): string[] {
  const labels = sessions.map(({ matches }) => {
    const oldest = matches.at(-1)

    return oldest ? sessionLabel(new Date(playedAtOf(oldest)), now, offsetMinutes) : ''
  })

  return labels.map((label, index) => {
    const isRepeated = index > 0 && labels[index - 1] === label && namedDays.has(label)

    return isRepeated ? `Earlier ${label.toLowerCase()}` : label
  })
}
