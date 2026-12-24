import { createFileRoute } from '@tanstack/react-router'
import { GuildBoard } from '../components/guilds/GuildBoard'
import { GuildControls } from '../components/guilds/GuildControls'
import { GuildFind } from '../components/guilds/GuildFind'
import type { GuildOrder } from '../components/guilds/guild-board-search'
import {
  defaultGuildOrder,
  guildBoardPageOf,
  guildBoardPageSize,
  lastGuildBoardPage,
  parseGuildBoardSearch,
} from '../components/guilds/guild-board-search'
import { BoardRange } from '../components/leaderboard/BoardRange'
import { usePickedSearch } from '../components/leaderboard/use-picked-search'
import { useShowRow } from '../components/leaderboard/use-show-row'
import { useSlowNavigation } from '../components/use-slow-navigation'
import type { FoundGuild } from '../server/guild-board'
import { getGuildBoard } from '../server/guild-board'

export const Route = createFileRoute('/leaderboard_/guilds')({
  validateSearch: parseGuildBoardSearch,
  loaderDeps: ({ search }) => ({ order: search.by ?? defaultGuildOrder, page: search.page ?? 1 }),
  loader: ({ deps }) => getGuildBoard({ data: deps }),
  head: () => ({ meta: [{ title: 'Guild rankings | BrawlTome' }] }),
  component: Guilds,
})

function Guilds() {
  const board = Route.useLoaderData()
  const { order: shownOrder, page } = Route.useLoaderDeps()
  const shown = Route.useSearch()
  const { found } = shown
  const navigate = Route.useNavigate()
  const isSlow = useSlowNavigation()
  const showOnceLoaded = useShowRow({ board, isLoading: isSlow, found })

  const picked = usePickedSearch({ path: Route.fullPath, shown, parse: parseGuildBoardSearch })
  const pickedOrder = picked.by ?? defaultGuildOrder

  function openOrder(order: GuildOrder) {
    void navigate({ search: { by: order === defaultGuildOrder ? undefined : order }, resetScroll: false })
  }

  function openPage(nextPage: number) {
    void navigate({ search: ({ by }) => ({ by, page: nextPage > 1 ? nextPage : undefined }) })
  }

  function openGuild({ guild, position }: FoundGuild) {
    const guildPage = guildBoardPageOf(position)

    showOnceLoaded(guild.id)

    void navigate({
      search: ({ by }) => ({ by, page: guildPage > 1 ? guildPage : undefined, found: guild.id }),
      resetScroll: false,
    })
  }

  const controls = (
    <GuildControls
      order={pickedOrder}
      onOrder={openOrder}
      find={<GuildFind order={pickedOrder} onFind={openGuild} />}
      range={
        board && (
          <BoardRange
            page={page}
            pageSize={guildBoardPageSize}
            totalRows={board.guilds}
            lastPage={lastGuildBoardPage}
            onPage={openPage}
          />
        )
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
