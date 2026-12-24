import type { EsportsProfile } from '../../../server/load-player'
import { formatEarnings } from './esports-format'

const figure = 'font-bold text-strong'

export function EsportsHeadline({ rankings, earnings }: Pick<EsportsProfile, 'rankings' | 'earnings'>) {
  return (
    <p className="numeric flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm whitespace-nowrap text-soft">
      {rankings.map((ranking) => (
        <span key={ranking.mode}>
          <span className={figure}>PR {ranking.rank}</span> {ranking.region} {ranking.mode}
        </span>
      ))}
      {earnings !== null && (
        <span>
          <span className={figure}>{formatEarnings(earnings)}</span> earned
        </span>
      )}
    </p>
  )
}
