import type { LeaderboardEntry } from '@brawltome/contracts'

// the numbers have four digits each, so the slashes line up
export function Rating({ rating, peakRating }: Pick<LeaderboardEntry, 'rating' | 'peakRating'>) {
  return (
    <span className="flex items-baseline justify-end numeric max-md:hidden">
      <span className="text-lg font-bold text-strong">{rating}</span>
      {peakRating !== null && (
        <>
          <span className="mx-1.5 text-sm text-soft/40 max-lg:hidden">/</span>
          <span className="text-sm text-soft max-lg:hidden">{peakRating}</span>
        </>
      )}
    </span>
  )
}
