import { createFileRoute } from '@tanstack/react-router'
import { StatsPage } from '../components/stats/StatsPage'

export const Route = createFileRoute('/stats')({
  head: () => ({ meta: [{ title: 'Statistics | BrawlTome' }] }),
  component: StatsPage,
})
