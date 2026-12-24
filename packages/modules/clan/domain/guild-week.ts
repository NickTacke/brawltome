const dayMs = 24 * 60 * 60 * 1000
const thursday = 4

// the day the game's guild week starts whose opening points are counted at this time: that Thursday, or the next one.
// guild points stand still from Wednesday 09:00 to Thursday 09:00 UTC, so a count on Wednesday opens Thursday's week
export function guildWeekStarting(countedAt: Date): string {
  const daysToThursday = (thursday - countedAt.getUTCDay() + 7) % 7

  return new Date(countedAt.getTime() + daysToThursday * dayMs).toISOString().slice(0, 10)
}
