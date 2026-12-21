export const hoursPerDay = 24
const windowHours = 3

// games by the visitor's own hours, from midnight on
export function toLocalHours(byUtcHour: readonly number[], offsetHours: number): number[] {
  return byUtcHour.map((_, hour) => byUtcHour[(hour - offsetHours + 2 * hoursPerDay) % hoursPerDay] ?? 0)
}

function gamesInWindow(hours: readonly number[], start: number): number {
  return Array.from({ length: windowHours }, (_, step) => hours[(start + step) % hoursPerDay] ?? 0).reduce(
    (total, games) => total + games,
    0,
  )
}

// a stretch and not one hour, as a single day has too few games to tell neighbouring hours apart
export function busiestStretch(hours: readonly number[]): { from: number; to: number } {
  const totals = hours.map((_, start) => gamesInWindow(hours, start))
  const from = totals.indexOf(Math.max(...totals))

  return { from, to: (from + windowHours) % hoursPerDay }
}

const noon = 12

function halfOfDay(hour: number): 'AM' | 'PM' {
  return hour < noon ? 'AM' : 'PM'
}

function hourOnTwelve(hour: number): number {
  return hour % noon === 0 ? noon : hour % noon
}

export function hourText(hour: number, isTwelveHourClock: boolean): string {
  return isTwelveHourClock ? `${hourOnTwelve(hour)} ${halfOfDay(hour)}` : `${String(hour).padStart(2, '0')}:00`
}

export function stretchText({ from, to }: { from: number; to: number }, isTwelveHourClock: boolean): string {
  if (isTwelveHourClock && halfOfDay(from) === halfOfDay(to)) {
    return `${hourOnTwelve(from)}–${hourText(to, true)}`
  }

  return `${hourText(from, isTwelveHourClock)}–${hourText(to, isTwelveHourClock)}`
}

// four steps, as nobody can rank finer shades at a glance
export function busyStep(games: number, most: number): 0 | 1 | 2 | 3 {
  const share = games / Math.max(most, 1)

  if (share < 0.25) {
    return 0
  }

  if (share < 0.5) {
    return 1
  }

  return share < 0.75 ? 2 : 3
}
