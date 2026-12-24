import type { MatchDetailContract, MatchInsights } from '@brawltome/contracts'
import { hasReliableNumbers } from '@brawltome/contracts/match-insights-rules'

type ReliabilityNoteProps = { match: MatchDetailContract; insights: MatchInsights }

export function ReliabilityNote({ match, insights }: ReliabilityNoteProps) {
  // the match and its stored insights each keep the checks of the line they were read from, which may be older
  const isReliable = hasReliableNumbers(match) && insights.extras.isReliable

  if (isReliable) {
    return null
  }

  return (
    <p role="note" className="mt-3 text-sm text-soft">
      Some numbers in this match may be off: they didn&rsquo;t all check out against the game&rsquo;s own counters.
    </p>
  )
}
