import type { MatchDetailContract } from '@brawltome/contracts'

export type PageKind = 'review' | 'plain'

// the review page needs insights, which the api builds only for stock 1v1 and 2v2
export function pageKindOf(detail: MatchDetailContract): PageKind {
  return detail.insights ? 'review' : 'plain'
}
