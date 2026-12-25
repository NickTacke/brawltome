import { createFileRoute } from '@tanstack/react-router'
import { LoadError } from '../components/page-message/LoadError'
import { StatsPage } from '../components/stats/StatsPage'
import { getStats } from '../server/stats'

export const Route = createFileRoute('/stats')({
  loader: () => getStats(),
  head: () => ({ meta: [{ title: 'Statistics | BrawlTome' }] }),
  errorComponent: StatsLoadError,
  component: Stats,
})

function Stats() {
  return <StatsPage {...Route.useLoaderData()} />
}

function StatsLoadError() {
  return <LoadError title="The statistics couldn't be loaded" retryHref="/stats" />
}
