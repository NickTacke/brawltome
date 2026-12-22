import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { MatchesView } from '../components/matches/MatchesView'
import { listQueues } from '../components/matches/matches-model'
import { addressText } from '../components/matches/search/search-text'
import { getMatchesPage } from '../server/replays'

const searchSchema = z.object({
  list: z.enum(['yours', 'everyone', 'older']).optional().catch(undefined),
  queue: z.enum(listQueues).optional().catch(undefined),
  // the router reads digits as a number
  q: z.union([z.string(), z.number()]).transform(String).transform(addressText).optional().catch(undefined),
})

export const Route = createFileRoute('/matches')({
  validateSearch: searchSchema,
  loaderDeps: ({ search: { queue, q } }) => ({ queue, q }),
  loader: ({ deps }) => getMatchesPage({ data: deps }),
  head: () => ({ meta: [{ title: 'Matches | BrawlTome' }] }),
  // the page lists one visitor's uploads, so no cache may keep it
  headers: () => ({ 'cache-control': 'private, no-store' }),
  component: MatchesRoute,
})

function MatchesRoute() {
  const page = Route.useLoaderData()
  const { list, ...filter } = Route.useSearch()

  return <MatchesView page={page} list={list} filter={filter} />
}
