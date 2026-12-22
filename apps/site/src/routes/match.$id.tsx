import { createFileRoute, notFound } from '@tanstack/react-router'
import { MatchByKind } from '../components/match/MatchByKind'
import { NotFound } from '../components/NotFound'
import { getMatch } from '../server/replays'

type MatchSearch = { player?: 'viewer' | 'a' | 'b'; page?: 'old' }

function playerOf(value: unknown): MatchSearch['player'] {
  return value === 'viewer' || value === 'a' || value === 'b' ? value : undefined
}

export const Route = createFileRoute('/match/$id')({
  // ?page=old shows the page from before the replay came first, and ?player=viewer that page with the replay viewer.
  // ?player=a and ?player=b are the two ways the part about one player can work
  validateSearch: (search: Record<string, unknown>): MatchSearch => {
    const player = playerOf(search.player)

    return { ...(player ? { player } : {}), ...(search.page === 'old' ? { page: 'old' } : {}) }
  },
  loader: async ({ params }) => {
    const match = await getMatch({ data: params.id }).catch(() => null)

    if (!match) {
      throw notFound()
    }

    return match
  },
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.mapName ?? 'Match'} | BrawlTome` }] }),
  notFoundComponent: NotFound,
  component: MatchRoute,
})

function MatchRoute() {
  const match = Route.useLoaderData()
  const { player, page } = Route.useSearch()

  return <MatchByKind match={match} isViewer={player === 'viewer'} isOldPage={page === 'old'} />
}
