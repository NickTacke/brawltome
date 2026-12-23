import { describe, expect, test } from 'bun:test'
import type { ClanProfileContract, ClanStandingContract } from '@brawltome/contracts'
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
import { guildBoardBody } from './ranking-fixtures'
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

const clan = {
  clanId: 77,
  clanName: 'Valhalla',
  clanCreateDate: '2020-01-01T00:00:00.000Z',
  clanXp: '5',
  clanLifetimeXp: '5',
  guildPoints: '5',
  notice: null,
  discordInviteCode: null,
  isRecruiting: false,
  profile: { lastSuccessAt: updatedAt },
  members: [],
} as unknown as ClanProfileContract

const ranks = { guildPointsRank: 1, lifetimeXpRank: 1, lastWeekPoints: null, lastWeekRank: null }

function renderGuild(standing: ClanStandingContract | null): string {
  return render(<GuildHeader clan={clan} standing={standing} refresh={refresh} />)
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
  const history = createMemoryHistory({ initialEntries: [`/guild/${page.clan.clanId}`] })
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
    const top = renderGuild({ ...ranks, tier: 5, weekRank: 4 })
    const small = renderGuild({ ...ranks, tier: 1, weekRank: 329 })

    expect(top).toContain(purple)
    expect(top).toMatch(/Rank last week<\/span>.*>4</)
    expect(small).toContain(teal)
    expect(small).not.toContain(wreath)
  })

  test('the guild route hands the standing to its header', async () => {
    const html = await renderGuildRoute({
      clan,
      standing: { ...ranks, tier: 5, weekRank: 4 },
      summaries: [],
      hasAllSummaries: true,
      loadedAt: updatedAt,
    })

    expect(html).toMatch(/<h1[^>]*text-\[#b98aff\][^>]*>Valhalla/)
    expect(html).toContain(wreath)
  })

  test('a guild page without a standing keeps its name', () => {
    const html = renderGuild(null)

    expect(html).toContain('Valhalla')
    expect(html).not.toContain(wreath)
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
    const [guild] = guildBoardBody({ page: 1, entryCount: 1, totalRows: 1 }).entries

    if (!guild) {
      throw new Error('the board has no guild')
    }

    const top = render(<TopGuildRow guild={{ ...guild, tier: 5, weekRank: 12 }} />)
    const small = render(<TopGuildRow guild={{ ...guild, tier: 1, weekRank: 12 }} />)

    expect(top).toContain(purple)
    expect(top).toMatch(/Rank last week<\/span>.*>12</)
    expect(small).toContain(teal)
    expect(small).not.toContain(wreath)
  })

  test('a guild on Home opens from anywhere in its row', () => {
    const { entries } = guildBoardBody({ page: 1, entryCount: 2, totalRows: 2 })

    expect(rowLinks(render(<TopGuilds guilds={entries} />))).toEqual(['/guild/10', '/guild/20'])
  })
})
