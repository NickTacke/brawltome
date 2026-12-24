import type { MatchDetailContract } from '@brawltome/contracts'

export type PageKind = 'review' | 'plain'

// the review page needs insights, which the api builds only for stock and timed matches with a timeline
export function pageKindOf(detail: MatchDetailContract): PageKind {
  return detail.insights ? 'review' : 'plain'
}

// art is only waited for where there is a timeline to draw, so without one the replay file is being read again
export function isBeingRead({ timelinePath, art }: Pick<MatchDetailContract, 'timelinePath' | 'art'>): boolean {
  return timelinePath === null && art.state === 'queued'
}
