import type { MatchInsights } from '@brawltome/contracts'
import { ADVANTAGE_SAMPLE_MS, ADVANTAGE_STOCK_DAMAGE } from '@brawltome/contracts/match-insights-rules'
import { isTimed } from '../places'

export const leadRule = `Stocks left minus damage on the current stock, added up per side. A stock counts as ${ADVANTAGE_STOCK_DAMAGE} damage, the typical KO damage in our replays.`

// the insights give the lead for the first player's side. it only says something between two sides that lose stocks
export function leadSamplesFor(insights: MatchInsights, slot: number): number[] {
  const sideCount = new Set(insights.summary.players.map((player) => player.side)).size

  if (sideCount !== 2 || isTimed(insights.summary)) {
    return []
  }

  const firstSide = insights.summary.players[0]?.side
  const pickedSide = insights.summary.players.find((player) => player.slot === slot)?.side

  if (pickedSide === firstSide) {
    return insights.advantage
  }

  return insights.advantage.map((lead) => -lead)
}

export function leadAt(samples: number[], timeMs: number): number {
  const index = Math.min(Math.round(timeMs / ADVANTAGE_SAMPLE_MS), samples.length - 1)

  return samples[index] ?? 0
}

// lead is in stocks, shown as +1.2
export function formatLead(lead: number): string {
  const rounded = Math.abs(lead).toFixed(1)

  if (rounded === '0.0') {
    return rounded
  }

  return `${lead > 0 ? '+' : '−'}${rounded}`
}

export function standingOf(lead: number): string {
  if (formatLead(lead) === '0.0') {
    return 'level'
  }

  return lead > 0 ? 'stocks ahead' : 'stocks behind'
}
