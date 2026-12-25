import { createFileRoute, notFound } from '@tanstack/react-router'
import { LoadError } from '../components/LoadError'
import { matchMeta } from '../components/match/link/link-meta'
import { MatchByKind } from '../components/match/MatchByKind'
import { useFreshMatch } from '../components/match/use-fresh-match'
import { NotFound } from '../components/NotFound'
import { getMatch } from '../server/replays'

const readMatch = (id: string) => getMatch({ data: id })

type MatchSearch = { player?: 'viewer'; page?: 'old' }

export const Route = createFileRoute('/match/$id')({
  // ?page=old shows the page from before the replay came first, and ?player=viewer that page with the replay viewer
  validateSearch: (search: Record<string, unknown>): MatchSearch => ({
    ...(search.player === 'viewer' ? { player: 'viewer' } : {}),
    ...(search.page === 'old' ? { page: 'old' } : {}),
  }),
  loader: async ({ params }) => {
    const match = await getMatch({ data: params.id })

    if (!match) {
      throw notFound()
    }

    return match
  },
  head: ({ loaderData }) => ({ meta: loaderData ? matchMeta(loaderData) : [{ title: 'Match | BrawlTome' }] }),
  notFoundComponent: NotFound,
  errorComponent: MatchLoadError,
  component: MatchRoute,
})

function MatchLoadError() {
  const { id } = Route.useParams()

  return <LoadError title="This match couldn't be loaded" retryHref={`/match/${encodeURIComponent(id)}`} />
}

function MatchRoute() {
  const match = useFreshMatch(Route.useLoaderData(), readMatch)
  const { player, page } = Route.useSearch()

  return <MatchByKind match={match} isViewer={player === 'viewer'} isOldPage={page === 'old'} />
}
