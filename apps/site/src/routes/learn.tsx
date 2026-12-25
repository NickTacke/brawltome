import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { ComingSoonPage } from '../components/coming-soon/ComingSoonPage'
import { LearnPage } from '../components/learn/LearnPage'
import type { LearnSearch } from '../components/learn/learn-choice'
import { getLearn } from '../server/learn'

const searchSchema = z.object({
  combo: z.string().optional().catch(undefined),
  room: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/learn')({
  validateSearch: searchSchema,
  loader: () => getLearn(),
  head: () => ({ meta: [{ title: 'Learn | BrawlTome' }] }),
  component: Learn,
})

function Learn() {
  const learn = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()

  // going back leads out of the page, not through every combo they looked at
  function onPick(picked: LearnSearch) {
    void navigate({ search: picked, replace: true, resetScroll: false })
  }

  return learn ? <LearnPage {...learn} search={search} onPick={onPick} /> : <ComingSoonPage slug="learn" />
}
