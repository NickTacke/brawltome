import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { loadForVisitor } from '../components/matches/load-for-visitor'
import { MatchesLoadError } from '../components/matches/MatchesLoadError'
import { MatchesView } from '../components/matches/MatchesView'
import { listQueues } from '../components/matches/matches-model'
import { Remembered } from '../components/matches/memory/Remembered'
import { textInAddress } from '../components/matches/search/search-text'
import { getMatchesPage } from '../server/replays'

const searchSchema = z.object({
  list: z.enum(['yours', 'everyone', 'older']).optional().catch(undefined),
  queue: z.enum(listQueues).optional().catch(undefined),
  q: z.unknown().transform(textInAddress).optional(),
  unranked: z.literal('shown').optional().catch(undefined),
})

export const Route = createFileRoute('/matches')({
  validateSearch: searchSchema,
  loaderDeps: ({ search: { queue, q, unranked } }) => ({ queue, q, unranked }),
  loader: ({ deps }) => loadForVisitor(getMatchesPage({ data: deps })),
  head: () => ({ meta: [{ title: 'Matches | BrawlTome' }] }),
  // the page lists one visitor's uploads, so no cache may keep it
  headers: () => ({ 'cache-control': 'private, no-store' }),
  component: MatchesRoute,
  errorComponent: MatchesLoadError,
})

function MatchesRoute() {
  const page = Route.useLoaderData()
  const { list, ...filter } = Route.useSearch()

  return (
    <Remembered part="page">
      <MatchesView page={page} list={list} filter={filter} />
    </Remembered>
  )
}
