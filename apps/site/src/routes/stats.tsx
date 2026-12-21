import { createFileRoute } from '@tanstack/react-router'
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

// a fixed message, the error itself is for the server log
function StatsLoadError() {
  return (
    <div className="py-16">
      <h1 className="text-heading font-semibold">The statistics couldn't be loaded</h1>
      <p className="mt-2 text-soft">Something went wrong on our side. It's usually back in a moment.</p>
      <a href="/stats" className="mt-4 inline-block text-primary underline underline-offset-4">
        Try again
      </a>
    </div>
  )
}
