export type StandingCounts = {
  standing: number
  rating: number
  peakRating: number | null
  wins: number
  losses: number
}

export type DayChange = { placesClimbed: number; rating: number; wins: number; losses: number }

// a season reset takes the games and the peak away. a few games of the old season can be won back within the day, the
// peak hardly ever
function hasNewSeason(now: StandingCounts, dayAgo: StandingCounts): boolean {
  const isPeakLower = now.peakRating !== null && dayAgo.peakRating !== null && now.peakRating < dayAgo.peakRating

  return isPeakLower || now.wins < dayAgo.wins || now.losses < dayAgo.losses
}

// null for a row that wasn't on the board then, or was there in another season
export function dayChangeOf(now: StandingCounts, dayAgo: StandingCounts | undefined): DayChange | null {
  if (!dayAgo || hasNewSeason(now, dayAgo)) {
    return null
  }

  return {
    placesClimbed: dayAgo.standing - now.standing,
    rating: now.rating - dayAgo.rating,
    wins: now.wins - dayAgo.wins,
    losses: now.losses - dayAgo.losses,
  }
}
