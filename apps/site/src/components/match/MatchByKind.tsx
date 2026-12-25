import type { MatchDetailContract } from '@brawltome/contracts'
import { Suspense } from 'react'
import { MatchView } from '../matches/MatchView'
import { LazyMatchPage } from './lazy-match-page'
import { ReplayPage } from './page/ReplayPage'

type MatchByKindProps = {
  match: MatchDetailContract
  isViewer?: boolean
  isOldPage?: boolean
  // the moment of the match its link is to
  openAtMs?: number | null
}

export function MatchByKind({ match, isViewer = false, isOldPage = false, openAtMs = null }: MatchByKindProps) {
  const { insights } = match

  // the api builds insights only for stock and timed matches with a timeline
  if (!insights) {
    return <MatchView match={match} />
  }

  // keyed by the match, so opening another starts fresh: no art, clock or camera carries over
  if (isOldPage || isViewer) {
    return (
      <Suspense>
        <LazyMatchPage key={match.id} match={match} insights={insights} isViewer={isViewer} />
      </Suspense>
    )
  }

  return <ReplayPage key={match.id} match={match} insights={insights} openAtMs={openAtMs} />
}
