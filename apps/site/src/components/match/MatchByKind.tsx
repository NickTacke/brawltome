import type { MatchDetailContract } from '@brawltome/contracts'
import { Suspense } from 'react'
import { MatchView } from '../matches/MatchView'
import { MatchPage } from './MatchPage'
import { pageKindOf } from './match-page-model'
import { LazyReplayPage } from './page/lazy-replay-page'

type MatchByKindProps = { match: MatchDetailContract; isViewer?: boolean; isOldPage?: boolean }

export function MatchByKind({ match, isViewer = false, isOldPage = false }: MatchByKindProps) {
  const { insights } = match

  if (pageKindOf(match) !== 'review' || !insights) {
    return <MatchView match={match} />
  }

  // keyed by the match, so opening another starts fresh: no art, clock or camera carries over
  if (isOldPage || isViewer) {
    return <MatchPage key={match.id} match={match} insights={insights} isViewer={isViewer} />
  }

  return (
    <Suspense>
      <LazyReplayPage key={match.id} match={match} insights={insights} />
    </Suspense>
  )
}
