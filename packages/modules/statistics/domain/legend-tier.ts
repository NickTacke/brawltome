import type { LegendStanding } from '@brawltome/player'

const diamondStart = 2000
const platinumStart = 1680
const platinumDivision = 64

// V1 has no tier on a legend. in December 2026 this gave the one of the game for all 9,395 legends from 1800 elo we had
// one of. reaching diamond keeps it for the season, a platinum division is lost again
export function boardLegendTier({ rating, peakRating }: Pick<LegendStanding, 'rating' | 'peakRating'>): string {
  if (Math.max(rating, peakRating) >= diamondStart) {
    return 'Diamond'
  }

  return `Platinum ${Math.floor((rating - platinumStart) / platinumDivision) + 1}`
}
