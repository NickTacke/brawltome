import { createFileRoute } from '@tanstack/react-router'
import type { BoardRegion } from '../components/home/home-filters'
import { defaultMode, parseRegion } from '../components/home/home-filters'
import { legendDisplayName } from '../components/home/legend-display-name'
import { rememberRegion } from '../components/home/region-cookie'
import { BoardControls } from '../components/leaderboard/BoardControls'
import { BoardRange } from '../components/leaderboard/BoardRange'
import { rowKey } from '../components/leaderboard/board-row'
import { PlayerFind } from '../components/leaderboard/find/PlayerFind'
import { LeaderboardBoard } from '../components/leaderboard/LeaderboardBoard'
import { LegendPicker } from '../components/leaderboard/LegendPicker'
import type { BoardPage } from '../components/leaderboard/leaderboard-search'
import {
  defaultPageSize,
  lastLeaderboardPage,
  parseLeaderboardSearch,
} from '../components/leaderboard/leaderboard-search'
import { usePickedSearch } from '../components/leaderboard/use-picked-search'
import { useShowRow } from '../components/leaderboard/use-show-row'
import { useSlowNavigation } from '../components/use-slow-navigation'
import type { FoundRow } from '../server/board-find'
import { getLeaderboardPage } from '../server/leaderboard'

function pageTitle(legend: string | undefined): string {
  return legend ? `Best ${legendDisplayName(legend)} players | BrawlTome` : 'Player rankings | BrawlTome'
}

export const Route = createFileRoute('/leaderboard')({
  validateSearch: parseLeaderboardSearch,
  loaderDeps: ({ search }) => ({
    mode: search.mode ?? defaultMode,
    region: search.region,
    legend: search.legend,
    page: search.page ?? 1,
  }),
  loader: ({ deps }) => getLeaderboardPage({ data: deps }),
  head: ({ match }) => ({ meta: [{ title: pageTitle(match.search.legend) }] }),
  component: Leaderboard,
})

// a new bracket, region or legend starts again from the first page
function useBoardFilters(shownRegion: BoardRegion) {
  const shown = Route.useSearch()
  const search = usePickedSearch({ path: Route.fullPath, shown, parse: parseLeaderboardSearch })
  const mode = search.mode ?? defaultMode
  const region = search.region ?? shownRegion
  const navigate = Route.useNavigate()

  function onRegion(picked: string) {
    const nextRegion = parseRegion(picked)

    if (!nextRegion) {
      return
    }

    rememberRegion(nextRegion)

    void navigate({
      search: (previous) => ({ ...previous, region: nextRegion, page: undefined, found: undefined }),
      resetScroll: false,
    })
  }

  function onMode(nextMode: string) {
    const nextSearch = (previous: Record<string, unknown>) =>
      parseLeaderboardSearch({ ...previous, mode: nextMode, page: undefined, found: undefined })

    void navigate({ search: nextSearch, resetScroll: false })
  }

  function onLegend(legend: string | undefined) {
    void navigate({
      search: (previous) => ({ ...previous, legend, page: undefined, found: undefined }),
      resetScroll: false,
    })
  }

  return { mode, region, legend: search.legend, onMode, onRegion, onLegend }
}

function useBoardPages(board: BoardPage | null, isLoading: boolean) {
  const { found } = Route.useSearch()
  const navigate = Route.useNavigate()
  const pageSize = board?.pageSize ?? defaultPageSize
  const showOnceLoaded = useShowRow({ board, isLoading, found })

  function openPage(page: number) {
    void navigate({ search: (previous) => ({ ...previous, page: page > 1 ? page : undefined, found: undefined }) })
  }

  function openRow(row: FoundRow) {
    const page = Math.ceil(row.standing / pageSize)
    const key = rowKey(row)

    showOnceLoaded(key)

    void navigate({
      search: (previous) => ({ ...previous, page: page > 1 ? page : undefined, found: key }),
      resetScroll: false,
    })
  }

  return { found, pageSize, openPage, openRow }
}

function Leaderboard() {
  const { region: shownRegion, board } = Route.useLoaderData()
  const { page } = Route.useLoaderDeps()
  const { mode, region, legend, onMode, onRegion, onLegend } = useBoardFilters(shownRegion)
  const isSlow = useSlowNavigation()
  const { found, pageSize, openPage, openRow } = useBoardPages(board, isSlow)

  const controls = (
    <BoardControls
      mode={mode}
      region={region}
      onMode={onMode}
      onRegion={onRegion}
      legendPicker={mode === defaultMode && <LegendPicker legend={legend} onLegend={onLegend} />}
      find={<PlayerFind mode={mode} region={region} legend={legend} onFind={openRow} />}
      range={
        board && (
          <BoardRange
            page={page}
            pageSize={pageSize}
            totalRows={board.totalRows}
            lastPage={lastLeaderboardPage}
            onPage={openPage}
          />
        )
      }
    />
  )

  return (
    <LeaderboardBoard
      controls={controls}
      board={board}
      page={page}
      found={found}
      isLoading={isSlow}
      isTeams={mode === '2v2'}
      legend={legend}
      isRegionShown={shownRegion === 'all'}
      onPage={openPage}
    />
  )
}
