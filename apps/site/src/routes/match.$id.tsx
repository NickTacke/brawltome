import { createFileRoute, notFound, useRouter } from '@tanstack/react-router'
import { useCallback } from 'react'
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
  const router = useRouter()
  const reload = useCallback(() => router.invalidate(), [router])

  useFreshMatch(match, readMatch, reload)

  return <MatchByKind match={match} isViewer={player === 'viewer'} isOldPage={page === 'old'} />
}
