export const hoursPerDay = 24
const windowHours = 3

// null for an hour we know too little about
export type HourGames = number | null

// half-hour time zones go to the nearest hour, as the games are counted per whole utc hour
export function offsetHoursOf(minutesBehindUtc: number): number {
  return Math.round(-minutesBehindUtc / 60)
}

// from the same offset as the games, or "now" would sit beside its own hour half of the time
export function localHour(utcHour: number, offsetHours: number): number {
  return (utcHour + offsetHours + hoursPerDay) % hoursPerDay
}

// games by the visitor's own hours, from midnight on
export function toLocalHours(byUtcHour: readonly HourGames[], offsetHours: number): HourGames[] {
  return byUtcHour.map((_, hour) => byUtcHour[(hour - offsetHours + 2 * hoursPerDay) % hoursPerDay] ?? null)
}

// a stretch with an unknown hour in it can't be compared with the others
function gamesInWindow(hours: readonly HourGames[], start: number): HourGames {
  let total = 0

  for (let step = 0; step < windowHours; step += 1) {
    const games = hours[(start + step) % hoursPerDay] ?? null

    if (games === null) {
      return null
    }

    total += games
  }

  return total
}

// a stretch and not one hour, as a single day has too few games to tell neighbouring hours apart
export function busiestStretch(hours: readonly HourGames[]): { from: number; to: number } | null {
  const totals = hours.map((_, start) => gamesInWindow(hours, start) ?? 0)
  const most = Math.max(...totals)

  if (most <= 0) {
    return null
  }

  const from = totals.indexOf(most)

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
