import { playedAtOf } from './played-at'
import { sessionLabel } from './session-label'
import type { Session } from './sessions'

const spokenDays = new Set(['Tonight', 'Today', 'Last night', 'Yesterday'])

// `Earlier tonight`, `Earlier on Saturday`, `Earlier on 12 Dec`
function earlier(label: string): string {
  return spokenDays.has(label) ? `Earlier ${label.toLowerCase()}` : `Earlier on ${label}`
}

// two sessions on one day would carry one name; the older of them says so
export function sessionLabelsOf(sessions: Session[], now: Date, offsetMinutes: number): string[] {
  const labels = sessions.map(({ matches }) => {
    const oldest = matches.at(-1)

    return oldest ? sessionLabel(new Date(playedAtOf(oldest)), now, offsetMinutes) : ''
  })

  return labels.map((label, index) => (label !== '' && labels[index - 1] === label ? earlier(label) : label))
}
