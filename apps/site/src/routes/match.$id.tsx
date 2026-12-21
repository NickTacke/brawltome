import { createFileRoute, notFound } from '@tanstack/react-router'
import { MatchByKind } from '../components/match/MatchByKind'
import { NotFound } from '../components/NotFound'
import { getMatch } from '../server/replays'

type MatchSearch = { player?: 'viewer'; page?: 'new' }

export const Route = createFileRoute('/match/$id')({
  // ?player=viewer plays the match in the replay viewer while it is being built
  // ?page=new shows the match page built round it
  validateSearch: (search: Record<string, unknown>): MatchSearch => ({
    ...(search.player === 'viewer' ? { player: 'viewer' } : {}),
    ...(search.page === 'new' ? { page: 'new' } : {}),
  }),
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

  return <MatchByKind match={match} isViewer={player === 'viewer'} isNewPage={page === 'new'} />
}
