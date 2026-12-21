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
