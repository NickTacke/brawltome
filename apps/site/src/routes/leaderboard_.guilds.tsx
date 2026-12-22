import { createFileRoute, useRouterState } from '@tanstack/react-router'
import { GuildBoard } from '../components/guilds/GuildBoard'
import { GuildControls } from '../components/guilds/GuildControls'
import { GuildFind } from '../components/guilds/GuildFind'
import type { GuildOrder } from '../components/guilds/guild-board-search'
import { defaultGuildOrder, parseGuildBoardSearch } from '../components/guilds/guild-board-search'
import { BoardRange } from '../components/leaderboard/BoardRange'
import { useShowRow } from '../components/leaderboard/use-show-row'
import { useSlowNavigation } from '../components/use-slow-navigation'
import type { FoundGuild } from '../server/guild-board'
import { getGuildBoard } from '../server/guild-board'

export const Route = createFileRoute('/leaderboard_/guilds')({
  validateSearch: parseGuildBoardSearch,
  loaderDeps: ({ search }) => ({ order: search.by ?? defaultGuildOrder, page: search.page ?? 1 }),
  loader: ({ deps }) => getGuildBoard({ data: deps }),
  head: () => ({ meta: [{ title: 'Guilds | Leaderboards | BrawlTome' }] }),
  component: Guilds,
})

function Guilds() {
  const board = Route.useLoaderData()
  const { order: shownOrder, page } = Route.useLoaderDeps()
  const { found } = Route.useSearch()
  const navigate = Route.useNavigate()
  const isSlow = useSlowNavigation()
  const showOnceLoaded = useShowRow({ board, isLoading: isSlow, found })

  // the location changes as soon as an order is picked, the route's own search only once the board has loaded
  const locationSearch = useRouterState({ select: (state) => state.location.search })
  const pickedOrder = parseGuildBoardSearch(locationSearch).by ?? defaultGuildOrder

  function openOrder(order: GuildOrder) {
    void navigate({ search: { by: order === defaultGuildOrder ? undefined : order }, resetScroll: false })
  }

  function openPage(nextPage: number) {
    void navigate({ search: ({ by }) => ({ by, page: nextPage > 1 ? nextPage : undefined }) })
  }

  function openGuild(guild: FoundGuild) {
    showOnceLoaded(guild.clanId)

    void navigate({
      search: ({ by }) => ({ by, page: guild.page > 1 ? guild.page : undefined, found: guild.clanId }),
      resetScroll: false,
    })
  }

  const controls = (
    <GuildControls
      order={pickedOrder}
      onOrder={openOrder}
      find={<GuildFind order={pickedOrder} onFind={openGuild} />}
      range={
        board && <BoardRange page={page} pageSize={board.pageSize} totalRows={board.totalRows} onPage={openPage} />
      }
    />
  )

  return (
    <GuildBoard
      controls={controls}
      board={board}
      order={shownOrder}
      page={page}
      found={found}
      isLoading={isSlow}
      onPage={openPage}
    />
  )
}
