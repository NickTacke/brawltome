import type { SeasonStartContract } from '@brawltome/contracts'

export type DailyGameCountDrops = { day: string; drops: number; points: number }

const firstKnownSeason: SeasonStartContract = { season: 39, startsAt: new Date(0).toISOString() }

export const firstDetectedSeason = 40

// measured on production history: 5 to 14% of points late in a season, 27 to 36% on the day of a reset
const minimumDrops = 30
const minimumDropShare = 0.25

// players first seen long after a reset keep the share high for weeks
const minimumSeasonDays = 60

const dayMs = 24 * 60 * 60 * 1000
const wednesday = 3
const seasonStartHourUtc = 14

// the ladder still served last season's standings 55 minutes after the start on 2026-12-16, then it went down until 16:00
const ladderResetMs = 2 * 60 * 60 * 1000

function dayStartMs(day: string): number {
  return Date.parse(`${day}T00:00:00.000Z`)
}

// a standing observed before this can still be last season's
export function ladderResetBy(startsAt: string): string {
  return new Date(Date.parse(startsAt) + ladderResetMs).toISOString()
}

// both ends as timestamps. the season running now has no end yet
export type SeasonSpan = { startsAt: string; endsAt: string | null }

// when the standings of one season were seen, null for a season we don't know
export function seasonSpan(seasons: readonly SeasonStartContract[], season: number): SeasonSpan | null {
  const index = seasons.findIndex((known) => known.season === season)

  if (index === -1) {
    return null
  }

  const next = seasons.at(index + 1)

  return { startsAt: ladderResetBy(seasons[index].startsAt), endsAt: next ? ladderResetBy(next.startsAt) : null }
}

// which season a standing seen at this time belongs to; seasons come oldest first
export function seasonAt(seasons: readonly SeasonStartContract[], seenAt: Date): number {
  const current = seasons.findLast(({ startsAt }) => Date.parse(ladderResetBy(startsAt)) <= seenAt.getTime())

  return (current ?? firstKnownSeason).season
}

function isResetDay({ drops, points }: DailyGameCountDrops): boolean {
  return drops >= minimumDrops && drops / points >= minimumDropShare
}

// seasons have started on wednesdays at 14:00 utc, and the first falling counts can be seen days later
function wednesdayStartOnOrBefore(day: string): string {
  const startMs = dayStartMs(day)
  const daysSinceWednesday = (new Date(startMs).getUTCDay() + 7 - wednesday) % 7

  return new Date(startMs - daysSinceWednesday * dayMs + seasonStartHourUtc * 60 * 60 * 1000).toISOString()
}

function isFarEnoughFrom(previous: SeasonStartContract, day: string): boolean {
  if (previous.season === firstKnownSeason.season) {
    return true
  }

  return dayStartMs(day) - Date.parse(previous.startsAt) >= minimumSeasonDays * dayMs
}

// oldest first; days must be in order
export function detectSeasonStarts(days: DailyGameCountDrops[]): SeasonStartContract[] {
  const seasons = [firstKnownSeason]
  let previous = firstKnownSeason

  for (const day of days) {
    if (!isResetDay(day) || !isFarEnoughFrom(previous, day.day)) {
      continue
    }

    const season = previous.season === firstKnownSeason.season ? firstDetectedSeason : previous.season + 1

    previous = { season, startsAt: wednesdayStartOnOrBefore(day.day) }
    seasons.push(previous)
  }

  return seasons
}
