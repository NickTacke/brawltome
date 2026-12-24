import { describe, expect, test } from 'bun:test'
import type { GuildDetailContract } from '@brawltome/contracts'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterContextProvider,
  RouterProvider,
} from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { GuildHeader } from '../src/components/guild/GuildHeader'
import { guildNameColour, rankInWreath } from '../src/components/guilds/guild-styles'
import { TopGuildRow } from '../src/components/home/TopGuildRow'
import { TopGuilds } from '../src/components/home/TopGuilds'
import { Identity } from '../src/components/player/Identity'
import { Route as GuildRoute } from '../src/routes/guild.$id'
import { routeTree } from '../src/routeTree.gen'
import type { GuildPage } from '../src/server/load-guild'
import type { PlayerData } from '../src/server/load-player'
import { guildBoardPage, guildDetail, guildStanding } from './guild-fixtures'
import { rowLinks } from './row-links'

const purple = 'text-[#b98aff]'
const teal = 'text-[#70c9d3]'
const wreath = 'viewBox="-11 -6.7 143.2 76.1"'
const refresh = { status: 'idle', onRetry: () => {} } as const
const updatedAt = '2026-12-22T09:00:00.000Z'

function render(element: ReactNode): string {
  const router = createRouter({ routeTree, history: createMemoryHistory() })

  return renderToStaticMarkup(<RouterContextProvider router={router}>{element}</RouterContextProvider>)
}

function guildWith({ tier, weekRank }: { tier: number; weekRank: number | null }): GuildDetailContract {
  return guildDetail({ tier, lastWeek: { rank: weekRank, previousRank: null, guildPoints: null } })
}

function renderGuild(guild: GuildDetailContract): string {
  return render(<GuildHeader guild={guild} refresh={refresh} />)
}

function renderPlayer(guild: PlayerData['clan']): string {
  const player: PlayerData = {
    brawlhallaId: 7,
    name: 'Seven',
    aliases: [],
    clan: guild,
    bestLegendNameKey: null,
    currentSeason: null,
    career: null,
    esports: null,
  }

  return render(<Identity player={player} loadedAt={updatedAt} refresh={refresh} />)
}

// the real page of the route, with a loader that answers at once
async function renderGuildRoute(page: GuildPage): Promise<string> {
  const rootRoute = createRootRoute()
  const { component } = GuildRoute.options
  const guildRoute = createRoute({ getParentRoute: () => rootRoute, path: '/guild/$id', loader: () => page, component })
  const history = createMemoryHistory({ initialEntries: [`/guild/${page.guild.id}`] })
  const router = createRouter({ routeTree: rootRoute.addChildren([guildRoute]), history })

  await router.load()

  return renderToStaticMarkup(<RouterProvider router={router as never} />)
}

describe('guild names', () => {
  test('every tier has a colour of its own, and an unknown one the plain text colour', () => {
    const colours = [1, 2, 3, 4, 5].map(guildNameColour)

    expect(new Set(colours).size).toBe(5)
    expect(colours).not.toContain('text-strong')
    expect(guildNameColour(undefined)).toBe('text-strong')
  })

  test.each([
    [{ tier: 5, weekRank: 1 }, 1],
    [{ tier: 5, weekRank: 999 }, 999],
    [{ tier: 5, weekRank: 1_000 }, null],
    [{ tier: 5, weekRank: null }, null],
    [{ tier: 4, weekRank: 1 }, null],
    [{}, null],
  ])('%j has the rank %p in the wreath', (guild, rank) => {
    expect(rankInWreath(guild)).toBe(rank)
  })

  test('a guild page shows the tier colour, and the rank of a purple guild', () => {
    const top = renderGuild(guildWith({ tier: 5, weekRank: 4 }))
    const small = renderGuild(guildWith({ tier: 1, weekRank: 329 }))

    expect(top).toContain(purple)
    expect(top).toMatch(/Rank last week<\/span>.*>4</)
    expect(small).toContain(teal)
    expect(small).not.toContain(wreath)
  })

  test('the guild route hands the guild to its header', async () => {
    const html = await renderGuildRoute({
      guild: guildWith({ tier: 5, weekRank: 4 }),
      summaries: [],
      hasAllSummaries: true,
      loadedAt: updatedAt,
    })

    expect(html).toMatch(/<h1[^>]*text-\[#b98aff\][^>]*>Valhalla/)
    expect(html).toContain(wreath)
  })

  test('a guild page counts its members, and says nothing for a guild whose members we never saw', () => {
    expect(renderGuild(guildDetail({ memberCount: 1 }))).toContain('1 member<')
    expect(renderGuild(guildDetail({ memberCount: null }))).not.toMatch(/\d members?</)
  })

  test('a guild page links to the Discord server of the guild', () => {
    const link = 'href="https://discord.gg/valhalla"'

    expect(renderGuild(guildDetail({ discordInvite: 'https://discord.gg/valhalla' }))).toContain(link)
    expect(renderGuild(guildDetail())).not.toContain('Guild Discord')
  })

  test("a player's guild shows the tier colour, and the rank of a purple guild", () => {
    const top = renderPlayer({ clanId: 77, clanName: 'Valhalla', tier: 5, weekRank: 4 })
    const small = renderPlayer({ clanId: 77, clanName: 'Valhalla', tier: 1, weekRank: null })

    expect(top).toContain(purple)
    expect(top).toMatch(/Rank last week<\/span>.*>4</)
    expect(small).toContain(teal)
    expect(small).not.toContain(wreath)
  })

  test("a guild on Home shows its tier's colour, and the rank of a purple guild", () => {
    const top = render(<TopGuildRow standing={guildStanding(12, { tier: 5 })} />)
    const small = render(<TopGuildRow standing={guildStanding(12, { tier: 1 })} />)

    expect(top).toContain(purple)
    expect(top).toMatch(/Rank last week<\/span>.*>12</)
    expect(small).toContain(teal)
    expect(small).not.toContain(wreath)
  })

  test('a guild on Home opens from anywhere in its row', () => {
    const { standings } = guildBoardPage({ page: 1, rowCount: 2, guilds: 2 })

    expect(rowLinks(render(<TopGuilds guilds={standings} />))).toEqual(['/guild/10', '/guild/20'])
  })
})
