// the V1 endpoint returns 'JPS' for Japan, the rest of the codebase uses 'JPN'
export function normalizeRegion(region: string): string {
  return region === 'JPS' ? 'JPN' : region
}

export type TierFallbackKind = 'none' | 'diamond' | 'unexpected_null'

function ratingBucket(rating: number): string {
  if (rating >= 2000) {
    return 'Diamond'
  }

  if (rating >= 1700) {
    return 'Platinum'
  }

  if (rating >= 1400) {
    return 'Gold'
  }

  if (rating >= 1200) {
    return 'Silver'
  }

  if (rating >= 1000) {
    return 'Bronze'
  }

  return 'Tin'
}

export function resolveTier(input: { apiTier: string | undefined | null; bestRating: number }): {
  tier: string
  fallback: TierFallbackKind
} {
  if (input.apiTier) {
    return { tier: input.apiTier, fallback: 'none' }
  }

  if (input.bestRating >= 2000) {
    return { tier: 'Diamond', fallback: 'diamond' }
  }

  return { tier: ratingBucket(input.bestRating), fallback: 'unexpected_null' }
}
