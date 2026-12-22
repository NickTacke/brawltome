import { createFileRoute, useRouterState } from '@tanstack/react-router'
import type { BoardRegion } from '../components/home/home-filters'
import { defaultMode, parseRegion } from '../components/home/home-filters'
import { rememberRegion } from '../components/home/region-cookie'
import { BoardControls } from '../components/leaderboard/BoardControls'
import { BoardRange } from '../components/leaderboard/BoardRange'
import { rowKey } from '../components/leaderboard/board-row'
import { PlayerFind } from '../components/leaderboard/find/PlayerFind'
import { LeaderboardBoard } from '../components/leaderboard/LeaderboardBoard'
import type { BoardPage } from '../components/leaderboard/leaderboard-search'
import { defaultPageSize, parseLeaderboardSearch } from '../components/leaderboard/leaderboard-search'
import { useShowRow } from '../components/leaderboard/use-show-row'
import { useSlowNavigation } from '../components/use-slow-navigation'
import type { FoundRow } from '../server/board-find'
import { getLeaderboardPage } from '../server/leaderboard'

export const Route = createFileRoute('/leaderboard')({
  validateSearch: parseLeaderboardSearch,
  loaderDeps: ({ search }) => ({ mode: search.mode ?? defaultMode, region: search.region, page: search.page ?? 1 }),
  loader: ({ deps }) => getLeaderboardPage({ data: deps }),
  head: () => ({ meta: [{ title: 'Leaderboards | BrawlTome' }] }),
  component: Leaderboard,
})

// a new bracket or region starts again from the first page
function useBoardFilters(shownRegion: BoardRegion) {
  // the location changes as soon as a filter is picked, the route's own search only once the board has loaded
  const locationSearch = useRouterState({ select: (state) => state.location.search })
  const search = parseLeaderboardSearch(locationSearch)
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

  return { mode, region, onMode, onRegion }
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
  const { mode, region, onMode, onRegion } = useBoardFilters(shownRegion)
  const isSlow = useSlowNavigation()
  const { found, pageSize, openPage, openRow } = useBoardPages(board, isSlow)

  const controls = (
    <BoardControls
      mode={mode}
      region={region}
      onMode={onMode}
      onRegion={onRegion}
      find={<PlayerFind mode={mode} region={region} onFind={openRow} />}
      range={board && <BoardRange page={page} pageSize={pageSize} totalRows={board.totalRows} onPage={openPage} />}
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
      isRegionShown={shownRegion === 'all'}
      onPage={openPage}
    />
  )
}
