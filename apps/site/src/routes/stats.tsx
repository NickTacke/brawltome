import { createFileRoute } from '@tanstack/react-router'
import { BoardView } from '../components/stats/BoardView'
import { MosaicView } from '../components/stats/MosaicView'
import { RegionView } from '../components/stats/RegionView'

const views = { board: BoardView, regions: RegionView, mosaic: MosaicView }
type ViewName = keyof typeof views

export const Route = createFileRoute('/stats')({
  validateSearch: (search: Record<string, unknown>): { view?: ViewName } => {
    const view = search.view

    return view === 'regions' || view === 'mosaic' ? { view } : {}
  },
  head: () => ({ meta: [{ title: 'Statistics | BrawlTome' }] }),
  component: StatsPreview,
})

function StatsPreview() {
  const View = views[Route.useSearch().view ?? 'board']

  return <View />
}
