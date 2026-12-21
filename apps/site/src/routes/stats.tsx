import { createFileRoute } from '@tanstack/react-router'
import { LegendsView } from '../components/stats/LegendsView'
import { RanksView } from '../components/stats/RanksView'
import { RecordsView } from '../components/stats/RecordsView'
import type { StatsView } from '../components/stats/StatsHeader'
import { statsViews } from '../components/stats/StatsHeader'
import { WeaponsView } from '../components/stats/WeaponsView'

const views = { ranks: RanksView, legends: LegendsView, weapons: WeaponsView, records: RecordsView }

export const Route = createFileRoute('/stats')({
  validateSearch: (search: Record<string, unknown>): { view?: StatsView } => {
    const view = statsViews.find((name) => name === search.view)

    return view && view !== 'ranks' ? { view } : {}
  },
  head: () => ({ meta: [{ title: 'Statistics | BrawlTome' }] }),
  component: Stats,
})

function Stats() {
  const View = views[Route.useSearch().view ?? 'ranks']

  return <View />
}
