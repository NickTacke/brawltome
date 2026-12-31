const dayMs = 24 * 60 * 60 * 1000
const wednesday = 3
const thursday = 4
const weekStartsAtMs = 9 * 60 * 60 * 1000

export function utcDay(at: Date): string {
  return at.toISOString().slice(0, 10)
}

// the day the game's guild week starts whose opening points are counted at this time: that Thursday, or the next one.
// guild points stand still from Wednesday 09:00 to Thursday 09:00 UTC, so a count on Wednesday opens Thursday's week
export function guildWeekStarting(countedAt: Date): string {
  const daysToThursday = (thursday - countedAt.getUTCDay() + 7) % 7

  return utcDay(new Date(countedAt.getTime() + daysToThursday * dayMs))
}

// the day the week being played started, a Thursday at 09:00 UTC. it runs until the next one starts, also through the day
// before that on which points stand still
export function runningGuildWeek(at: Date): string {
  const sinceWeekStart = new Date(at.getTime() - weekStartsAtMs)
  const daysSinceThursday = (sinceWeekStart.getUTCDay() - thursday + 7) % 7

  return utcDay(new Date(sinceWeekStart.getTime() - daysSinceThursday * dayMs))
}

// from Wednesday to Thursday at 09:00 UTC nobody earns guild points
export function areGuildPointsPaused(at: Date): boolean {
  const aDayLater = new Date(at.getTime() + dayMs)

  return runningGuildWeek(aDayLater) !== runningGuildWeek(at)
}

// the Thursday on which the week a board ranks ends. the game ranks a week on Wednesday morning, a day before it ends, so
// a board read on Wednesday can still be of the week before
export function rankedWeekEnding(collectedAt: Date, isNewRanking: boolean): string {
  if (collectedAt.getUTCDay() === wednesday && isNewRanking) {
    return guildWeekStarting(collectedAt)
  }

  const daysSinceThursday = (collectedAt.getUTCDay() - thursday + 7) % 7

  return utcDay(new Date(collectedAt.getTime() - daysSinceThursday * dayMs))
}
