import type { MatchInsights, Moment, ReviewScope } from '@brawltome/contracts'

export type ReviewChoice = { key: ReviewScope; label: string; stops: Moment[] }

// key moments are the KOs and heavy punishes on either side
const scopeLabels: Array<[ReviewScope, string]> = [
  ['key', 'Key moments'],
  ['taken', 'Hits taken'],
  ['dealt', 'Punishes landed'],
  ['kos', 'KOs'],
]

export function reviewChoicesOf(insights: MatchInsights, slot: number): ReviewChoice[] {
  const momentsByKey = new Map(insights.insights.moments.map((moment) => [moment.key, moment]))

  const stopsOf = (scope: ReviewScope) =>
    insights.reviewStops
      .filter((stop) => stop.slot === slot && stop.scope === scope)
      .flatMap((stop) => momentsByKey.get(stop.momentKey) ?? [])

  return scopeLabels.map(([key, label]) => ({ key, label, stops: stopsOf(key) }))
}
