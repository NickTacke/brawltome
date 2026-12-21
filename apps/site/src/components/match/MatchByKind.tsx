import type { MatchDetailContract } from '@brawltome/contracts'
import { MatchView } from '../matches/MatchView'
import { MatchPage } from './MatchPage'
import { pageKindOf } from './match-page-model'

export function MatchByKind({ match, isViewer = false }: { match: MatchDetailContract; isViewer?: boolean }) {
  const { insights } = match

  // keyed by the match, so opening another starts fresh: no art, clock or camera carries over
  if (pageKindOf(match) === 'review' && insights) {
    return <MatchPage key={match.id} match={match} insights={insights} isViewer={isViewer} />
  }

  return <MatchView match={match} />
}
