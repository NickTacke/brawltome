const hourMs = 60 * 60_000
const dayMs = 24 * hourMs

// a night of matches runs past midnight; until this hour the day before isn't over
const dayStartsAtHour = 5
const eveningStartsAtHour = 18

// from about here a date could be this year's too
const yearSaidAfterDays = 300

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// the visitor's wall clock as a date whose UTC fields are their local ones
function wallClock(at: Date, offsetMinutes: number): Date {
  return new Date(at.getTime() - offsetMinutes * 60_000)
}

function playDay(wall: Date): number {
  return Math.floor((wall.getTime() - dayStartsAtHour * hourMs) / dayMs)
}

function isEvening(wall: Date): boolean {
  const hour = wall.getUTCHours()

  return hour >= eveningStartsAtHour || hour < dayStartsAtHour
}

// what a player calls the session: `Tonight`, `Today`, `Last night`, `Yesterday`, `Saturday`, `12 Dec`,
// `12 Dec 2023`.
// offsetMinutes is the browser's `getTimezoneOffset`
export function sessionLabel(startedAt: Date, now: Date, offsetMinutes: number): string {
  const started = wallClock(startedAt, offsetMinutes)
  const daysAgo = playDay(wallClock(now, offsetMinutes)) - playDay(started)

  if (daysAgo <= 0) {
    return isEvening(started) ? 'Tonight' : 'Today'
  }

  if (daysAgo === 1) {
    return isEvening(started) ? 'Last night' : 'Yesterday'
  }

  // the day the clock said, as the hours stand beside it
  if (daysAgo < 7) {
    return weekdays[started.getUTCDay()] ?? ''
  }

  const date = `${started.getUTCDate()} ${months[started.getUTCMonth()] ?? ''}`

  return daysAgo < yearSaidAfterDays ? date : `${date} ${started.getUTCFullYear()}`
}
