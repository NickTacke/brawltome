import type { MatchInsights } from '@brawltome/contracts'
import { placedSidesOf } from './places'

// `2v2`, `1v3`, or `FFA` with more than two sides
function sizeOf({ summary }: MatchInsights): string {
  const [first, second, ...others] = placedSidesOf(summary)

  return first && second && others.length === 0 ? `${first.players.length}v${second.players.length}` : 'FFA'
}

function queueWord({ extras }: MatchInsights): string {
  if (extras.isRanked) {
    return 'Ranked'
  }

  return extras.queue === 'unranked' || extras.queue === 'other' ? 'Unranked' : 'Custom'
}

// as players say it: `Ranked 2v2`, `Custom FFA`, `Unranked timed FFA`
export function queueName(insights: MatchInsights): string {
  const mode = insights.summary.modeName === 'Timed' ? 'timed ' : ''

  return `${queueWord(insights)} ${mode}${sizeOf(insights)}`
}
