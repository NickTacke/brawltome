import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { ComingSoonPage } from '../components/coming-soon/ComingSoonPage'
import type { CodexSearch } from '../components/learn/codex/codex-choice'
import { LearnPage } from '../components/learn/LearnPage'
import { getLearn } from '../server/learn'

const asked = z.string().optional().catch(undefined)

const searchSchema = z.object({
  do: asked,
  combo: asked,
  entry: asked,
  weapon: asked,
  starts: asked,
  damage: z.number().optional().catch(undefined),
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

  // going back leads out of the page, not through every weapon they looked at
  function onFilter(filtered: CodexSearch) {
    void navigate({ search: filtered, replace: true, resetScroll: false })
  }

  return learn ? <LearnPage {...learn} search={search} onFilter={onFilter} /> : <ComingSoonPage slug="learn" />
}
