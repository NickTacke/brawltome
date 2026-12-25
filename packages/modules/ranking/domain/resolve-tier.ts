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

export function resolveTier(input: { apiTier: string | null; bestRating: number }): string {
  return input.apiTier || ratingBucket(input.bestRating)
}
