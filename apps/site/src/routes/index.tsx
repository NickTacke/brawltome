import { createFileRoute, useRouterState } from '@tanstack/react-router'
import { HomeFilters } from '../components/home/HomeFilters'
import { HomeHero } from '../components/home/HomeHero'
import { defaultMode, parseBoardSearch, parseRegion } from '../components/home/home-filters'
import { LegendsRow } from '../components/home/LegendsRow'
import { PatchNews } from '../components/home/PatchNews'
import { rememberRegion } from '../components/home/region-cookie'
import { TopGuilds } from '../components/home/TopGuilds'
import { TopPlayers } from '../components/home/TopPlayers'
import { useSlowNavigation } from '../components/use-slow-navigation'
import { getMetaLegends, getMostPlayedLegends, getPatches, getTopGuilds, getTopPlayers } from '../server/home'

export const Route = createFileRoute('/')({
  validateSearch: parseBoardSearch,
  loaderDeps: ({ search }) => ({ mode: search.mode ?? defaultMode, region: search.region }),
  loader: async ({ deps }) => {
    const [board, guilds, mostPlayedLegends, metaLegends, patches] = await Promise.all([
      getTopPlayers({ data: deps }),
      getTopGuilds(),
      getMostPlayedLegends(),
      getMetaLegends(),
      getPatches(),
    ])

    return { board, guilds, mostPlayedLegends, metaLegends, patches }
  },
  // filters live in the address, so every board variant points search engines at the one home page
  head: () => ({ links: [{ rel: 'canonical', href: 'https://brawltome.app/' }] }),
  component: Home,
})

// wider than the main column on large screens, lined up with the footer
const wideLayout = 'xl:relative xl:left-1/2 xl:w-[min(87.5rem,calc(100vw-11.5625rem))] xl:-translate-x-1/2'

const halvesStyle =
  'grid gap-y-8 xl:grid-cols-2 xl:divide-x xl:divide-line/50 xl:[&>*:first-child]:pr-12 xl:[&>*:last-child]:pl-12'

function Home() {
  const { board, guilds, mostPlayedLegends, metaLegends, patches } = Route.useLoaderData()
  const isSlow = useSlowNavigation()

  // the location changes as soon as a filter is picked, the route's own search only once the board has loaded
  const locationSearch = useRouterState({ select: (state) => state.location.search })
  const search = parseBoardSearch(locationSearch)
  const mode = search.mode ?? defaultMode
  const region = search.region ?? board.region
  const navigate = Route.useNavigate()

  function changeRegion(picked: string) {
    const nextRegion = parseRegion(picked)

    if (!nextRegion) {
      return
    }

    rememberRegion(nextRegion)
    void navigate({ search: (previous) => ({ ...previous, region: nextRegion }), resetScroll: false })
  }

  function changeMode(nextMode: string) {
    void navigate({ search: (previous) => parseBoardSearch({ ...previous, mode: nextMode }), resetScroll: false })
  }

  const filters = <HomeFilters mode={mode} region={region} onMode={changeMode} onRegion={changeRegion} />

  return (
    <div
      className={`divide-y divide-line/50 md:px-10 xl:px-0 ${wideLayout} [&>*]:py-8 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0`}
    >
      <HomeHero />
      <div data-search-dim className={halvesStyle}>
        <TopPlayers
          entries={board.entries}
          filters={filters}
          isLoading={isSlow}
          isTeams={mode === '2v2'}
          isRegionShown={board.region === 'all'}
        />
        <TopGuilds guilds={guilds} />
      </div>
      <LegendsRow mostPlayed={mostPlayedLegends} meta={metaLegends} />
      {patches && (
        <div data-search-dim>
          <PatchNews notes={patches} />
        </div>
      )}
    </div>
  )
}
