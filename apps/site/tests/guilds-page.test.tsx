import { describe, expect, test } from 'bun:test'
import type { GuildContract } from '@brawltome/contracts'
import { GuildBoard } from '../src/components/guilds/GuildBoard'
import type { GuildTableProps } from '../src/components/guilds/GuildTable'
import type { GuildBoardPage } from '../src/server/guild-board'
import { guildBoardPage, guildStanding, listedGuild } from './guild-fixtures'
import { renderWithRoutes } from './render-in-router'
import { rowLinks } from './row-links'

function renderBoard(board: GuildBoardPage | null, options: Partial<GuildTableProps> = {}): string {
  const table: Omit<GuildTableProps, 'board'> = {
    order: 'lastWeek',
    page: 1,
    found: undefined,
    isLoading: false,
    ...options,
  }

  return renderWithRoutes(<GuildBoard {...table} board={board} controls={null} onPage={() => {}} />)
}

const { lastWeek, oneVsOne } = listedGuild(1)

// a board of one guild
function boardWith(changes: Partial<GuildContract>, place = 1): GuildBoardPage {
  return { guilds: 1, standings: [guildStanding(place, changes)] }
}

function boardWithWeek(changes: Partial<GuildContract['lastWeek']>, place = 1): GuildBoardPage {
  return boardWith({ lastWeek: { ...lastWeek, ...changes } }, place)
}

function boardWithLadder(changes: Partial<GuildContract['oneVsOne']>): GuildBoardPage {
  return boardWith({ oneVsOne: { ...oneVsOne, ...changes } })
}

function columnNames(html: string): string[] {
  return [...html.matchAll(/<th [^>]*>([^<]*)<\/th>/g)].map(([, name]) => name ?? '')
}

const wreath = 'viewBox="-11 -6.7 143.2 76.1"'

describe('guilds page', () => {
  test('shows every guild of the page once, opened from anywhere in its row, with a pager', () => {
    const board = guildBoardPage({ page: 2, rowCount: 30, guilds: 500 })
    const html = renderBoard(board, { page: 2 })

    expect(rowLinks(html)).toEqual(board.standings.map(({ guild }) => `/guild/${guild.id}`))
    expect(html).toContain('31–60 of 500')
  })

  test('is titled guild rankings and links to the player rankings', () => {
    const html = renderBoard(boardWith({}))

    expect(html).toMatch(/<h1[^>]*>.*Guild rankings.*<\/h1>/)
    expect(html).toMatch(/<a[^>]*href="\/leaderboard"[^>]*>.*Player rankings/)
  })

  test('puts the ranked number first, and average elo always last', () => {
    expect(columnNames(renderBoard(boardWith({}))).slice(2, 5)).toEqual(['Last week', 'All-time', 'Avg. Elo'])

    expect(columnNames(renderBoard(boardWith({}), { order: 'xp' })).slice(2, 5)).toEqual([
      'XP',
      'Last week',
      'Avg. Elo',
    ])

    expect(columnNames(renderBoard(boardWith({}), { order: 'averageElo' })).slice(2, 5)).toEqual([
      'Last week',
      'All-time',
      'Avg. Elo',
    ])
  })

  test('ranks this week by what each guild earned so far, beside its last week', () => {
    const html = renderBoard(boardWith({ thisWeek: { guildPoints: 12_345 } }), { order: 'thisWeek' })

    expect(columnNames(html).slice(2, 5)).toEqual(['This week', 'Last week', 'Avg. Elo'])
    expect(html).toContain('>12,345<')
  })

  test('says that nobody has points when the week has just started', () => {
    const empty: GuildBoardPage = { guilds: 0, standings: [] }

    expect(renderBoard(empty, { order: 'thisWeek' })).toContain('No points earned yet this week')
    expect(renderBoard(empty)).toContain('No guilds on this board yet')
  })

  test('writes the ranked number out and shortens the others', () => {
    const numbers = { lastWeek: { ...lastWeek, guildPoints: 418_250 }, guildPoints: 34_512_345 }
    const byWeek = renderBoard(boardWith(numbers))
    const byAllTime = renderBoard(boardWith(numbers), { order: 'allTime' })

    expect(byWeek).toContain('>418,250<')
    expect(byWeek).toContain('title="34,512,345">34.5M<')
    expect(byAllTime).toContain('>34,512,345<')
    expect(byAllTime).toContain('title="418,250">418K<')
  })

  test.each([
    ['999', '999'],
    ['1000', '1K'],
    ['999499', '999K'],
    ['999500', '1.0M'],
    ['99949999', '99.9M'],
    ['99950000', '100M'],
    ['123400000', '123M'],
  ])('shortens %s to %s', (points, short) => {
    expect(renderBoard(boardWithWeek({ guildPoints: Number(points) }), { order: 'allTime' })).toContain(`">${short}<`)
  })

  test('a number that is not known is a dash', () => {
    const html = renderBoard(boardWithWeek({ guildPoints: null }))

    expect(html).toContain('>–<')
  })

  test('shows how a guild moved since the week before, only where the week ranks', () => {
    const climbed = boardWithWeek({ previousRank: 5 }, 4)

    expect(renderBoard(climbed)).toContain('title="Up 1 place from the week before"')
    expect(renderBoard(climbed, { order: 'allTime' })).not.toContain('from the week before')

    expect(renderBoard(boardWithWeek({ previousRank: 5 }, 7))).toContain('title="Down 2 places from the week before"')
  })

  test('says nothing about a guild that kept its place, or was not ranked the week before', () => {
    for (const previousRank of [4, null]) {
      expect(renderBoard(boardWithWeek({ previousRank }, 4))).not.toContain('from the week before')
    }
  })

  test("a guild's name has the colour of its tier", () => {
    expect(renderBoard(boardWith({ tier: 5 }))).toContain('text-[#b98aff]')
    expect(renderBoard(boardWith({ tier: 1 }))).toContain('text-[#70c9d3]')
  })

  test('only a guild of the top tier wears the wreath', () => {
    expect(renderBoard(boardWith({ tier: 5 }))).toContain(wreath)
    expect(renderBoard(boardWith({ tier: 4 }))).not.toContain(wreath)
  })

  test('ranked by another number, a top tier guild keeps its rank of the week beside its name', () => {
    const ranked = boardWithWeek({ rank: 12 })

    expect(renderBoard(ranked, { order: 'xp' })).toContain('title="Rank last week"')
    expect(renderBoard(ranked)).not.toContain('title="Rank last week"')
    expect(renderBoard(boardWithWeek({ rank: null }), { order: 'xp' })).not.toContain(wreath)
  })

  test('a rank of four digits has no wreath, like in the game', () => {
    expect(renderBoard(boardWith({}, 999))).toContain(wreath)
    expect(renderBoard(boardWith({}, 1_000))).not.toContain(wreath)
    expect(renderBoard(boardWithWeek({ rank: 1_000 }), { order: 'xp' })).not.toContain(wreath)
  })

  test('links to the top player, and leaves a guild without one empty', () => {
    expect(renderBoard(boardWith({}))).toContain('href="/player/1"')
    expect(renderBoard(boardWithLadder({ bestPlayer: null }))).not.toContain('href="/player/')
  })

  test('what has a click or a note of its own stays above the link of its row', () => {
    const html = renderBoard(boardWithWeek({ previousRank: 5 }, 4))
    const tags = html.match(/<[^/][^>]*>/g) ?? []
    const isLifted = (tag: string | undefined) => tag?.includes('relative z-10') === true
    const bar = tags.findIndex((tag) => tag.includes('ranked members'))

    expect(isLifted(tags.find((tag) => tag.includes('href="/player/4"')))).toBe(true)
    expect(isLifted(tags.find((tag) => tag.includes('from the week before')))).toBe(true)
    // the bar's button sits in the panel's root, the lifted part is around that
    expect(isLifted(tags[bar - 2])).toBe(true)
  })

  test('counts the ranked members, and draws nothing without any', () => {
    const nobody = { valhallan: 0, diamond: 0, platinum: 0, gold: 0, silverOrLower: 0 }

    expect(renderBoard(boardWith({}))).toContain(
      'aria-label="40 ranked members: 1 Valhallan, 4 Diamond, 10 Platinum, 20 Gold, 5 Silver or lower"',
    )

    expect(renderBoard(boardWithLadder({ tiers: nobody }))).not.toContain('ranked members')
  })

  test('draws the bar as a share of 100 ranked members, and never past its end', () => {
    const tiers = { valhallan: 0, diamond: 0, platinum: 0, gold: 0, silverOrLower: 120 }

    expect(renderBoard(boardWith({}))).toContain('style="width:40cqi"')
    expect(renderBoard(boardWithLadder({ tiers }))).toContain('style="width:100cqi"')
  })

  test('a guild whose members we never saw has a dash instead of zero', () => {
    expect(renderBoard(boardWith({ memberCount: 0 }))).toContain('>0<span')
    expect(renderBoard(boardWith({ memberCount: null }))).toContain('>–<span')
  })

  test('a failed read says so, without a pager', () => {
    const html = renderBoard(null)

    expect(html).toContain('The guilds couldn&#x27;t be loaded')
    expect(html).not.toContain('Next page')
  })

  test('an empty board says so, without a pager', () => {
    const html = renderBoard(guildBoardPage({ page: 1, rowCount: 0, guilds: 0 }))

    expect(html).toContain('No guilds on this board yet')
    expect(html).not.toContain('Next page')
  })

  test('a page past the end says so, and keeps the pager to go back', () => {
    const html = renderBoard(guildBoardPage({ page: 40, rowCount: 0, guilds: 500 }), { page: 40 })

    expect(html).toContain('Page 40 is past the end of this board')
    expect(html).toContain('0–0 of 500')
  })
})
