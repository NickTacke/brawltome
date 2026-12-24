import { createFileRoute } from '@tanstack/react-router'
import { ComingSoonPage } from '../components/coming-soon/ComingSoonPage'
import { LearnPage } from '../components/learn/LearnPage'
import { getLearn } from '../server/learn'

export const Route = createFileRoute('/learn')({
  loader: () => getLearn(),
  head: () => ({ meta: [{ title: 'Learn | BrawlTome' }] }),
  component: Learn,
})

function Learn() {
  const learn = Route.useLoaderData()

  return learn ? <LearnPage {...learn} /> : <ComingSoonPage slug="learn" />
}
