import { createFileRoute, notFound } from '@tanstack/react-router'
import { matchMeta } from '../components/match/link/link-meta'
import { linkedMomentOf, parseMoment } from '../components/match/link/moment-address'
import { MatchByKind } from '../components/match/MatchByKind'
import { replayPreloads } from '../components/match/replay-preloads'
import { useFreshMatch } from '../components/match/use-fresh-match'
import { LoadError } from '../components/page-message/LoadError'
import { NotFoundMessage } from '../components/page-message/NotFound'
import { getMatch } from '../server/replays'

const readMatch = (id: string) => getMatch({ data: id })

type MatchSearch = { player?: 'viewer'; page?: 'old'; t?: number }

export const Route = createFileRoute('/match/$id')({
  // ?page=old shows the page from before the replay came first, and ?player=viewer that page with the replay viewer.
  // ?t=83 opens the replay at that second
  validateSearch: (search: Record<string, unknown>): MatchSearch => {
    const t = parseMoment(search.t)

    return {
      ...(search.player === 'viewer' ? { player: 'viewer' } : {}),
      ...(search.page === 'old' ? { page: 'old' } : {}),
      ...(t === undefined ? {} : { t }),
    }
  },
  loader: async ({ params }) => {
    const match = await getMatch({ data: params.id })

    if (!match) {
      throw notFound()
    }

    return match
  },
  head: ({ loaderData, match }) => ({
    meta: loaderData
      ? matchMeta(loaderData, linkedMomentOf(loaderData, match.search.t))
      : [{ title: 'Match | BrawlTome' }],
    links: loaderData && match.search.page !== 'old' ? replayPreloads(loaderData) : [],
  }),
  notFoundComponent: MatchNotFound,
  errorComponent: MatchLoadError,
  component: MatchRoute,
})

function MatchNotFound() {
  return <NotFoundMessage title="Match not found" detail="Check the link, or search for one of its players." />
}

function MatchLoadError() {
  return <LoadError title="This match couldn't be loaded" />
}

function MatchRoute() {
  const match = useFreshMatch(Route.useLoaderData(), readMatch)
  const { player, page, t } = Route.useSearch()

  return (
    <MatchByKind
      match={match}
      isViewer={player === 'viewer'}
      isOldPage={page === 'old'}
      openAtMs={linkedMomentOf(match, t)}
    />
  )
}
