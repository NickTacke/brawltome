import type { EsportsProfile } from '../../../server/load-player'
import type { EsportsMode } from './esports-format'
import { formatEarnings } from './esports-format'

type EsportsHeadlineProps = {
  rankings: EsportsProfile['rankings']
  earnings: number | null
  // the one mode shown, null when both are
  mode: EsportsMode | null
}

const figure = 'font-bold text-strong'

export function EsportsHeadline({ rankings, earnings, mode }: EsportsHeadlineProps) {
  const shown = rankings.filter((ranking) => mode === null || ranking.mode === mode)

  if (shown.length === 0 && earnings === null) {
    return null
  }

  return (
    <p className="numeric flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm whitespace-nowrap text-soft">
      {shown.map((ranking) => (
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
