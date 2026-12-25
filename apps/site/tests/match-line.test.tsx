import { describe, expect, test } from 'bun:test'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { renderToStaticMarkup } from 'react-dom/server'
import { lineOf } from '../src/components/matches/list/line-of'
import { MatchLine } from '../src/components/matches/list/MatchLine'
import type { ListMatch } from '../src/components/matches/matches-model'
import { routeTree } from '../src/routeTree.gen'

const mapPictureUrl = 'https://art.brawltome.app/sheets/0a595e48e9f677f4.webp'
const moves = ['Down light', 'Side light', 'Neutral light', 'Down air'].map((move) => ({ move, weapon: 'Sword' }))

function matchOf(sideSizes: number[]): ListMatch {
  const teams = sideSizes.flatMap((size, side) => Array.from({ length: size }, () => side))

  return {
    id: 'one',
    patch: '11.02',
    mapName: 'Mishima Dojo',
    modeName: 'Stock',
    isRanked: true,
    isCustom: false,
    queue: 'ranked',
    hasTeams: teams.length > sideSizes.length,
    stocks: 3,
    durationMs: 115_000,
    parsedAt: '2026-12-22T12:00:00.000Z',
    mapPictureUrl,
    players: teams.map((team, index) => ({
      slot: index + 1,
      brawlhallaId: 1001 + index,
      name: `Player ${index + 1}`,
      team,
      legendId: 3,
      legendName: 'Ember',
      legendKey: 'ember',
      kos: 1,
      deaths: 1,
      damageDealt: 250,
      score: null,
      isWinner: team === 0,
      bestString: { damage: 60, moves },
    })),
  }
}

function lineFor(...sideSizes: number[]): string {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/matches'] }) })

  return renderToStaticMarkup(
    <RouterContextProvider router={router}>
      <MatchLine line={lineOf(matchOf(sideSizes), 1001)} playerId={1001} />
    </RouterContextProvider>,
  )
}

// what a phone draws, going by the class that takes it away from a tablet
function onPhone(html: string): string[] {
  const parts = [...html.matchAll(/<(?:img|span)[^>]*?class="([^"]*)"[^>]*>([^<]*)/g)]

  return parts
    .filter(([, look]) => /(^| )md:hidden|:max-md:\[display/.test(look ?? ''))
    .map(([part, , text]) => text || part)
}

describe('which match a line is, on a phone', () => {
  test('a 1v1 has the picture of the map beside the one face, and its name and length under the opponent', () => {
    const html = lineFor(1, 1)

    expect(onPhone(html).filter((part) => part.includes(mapPictureUrl))).toHaveLength(1)
    expect(html).toContain('>Mishima Dojo</span><span>· 1:55</span>')
  })

  test('a 2v2 has two faces there, and the name of the map under both opponents', () => {
    const phone = onPhone(lineFor(2, 2))

    expect(phone.filter((part) => part.includes(mapPictureUrl))).toHaveLength(0)
    expect(phone).toContain('Mishima Dojo')
  })

  test('three opponents leave room for the name, more don’t', () => {
    expect(onPhone(lineFor(3, 3)).at(0)).toBe('Mishima Dojo')
    expect(lineFor(1, 1, 1, 1)).toContain('line-clamp-2')
    expect(lineFor(4, 4)).not.toContain('line-clamp-2')
  })
})

// an older line has the map in a box of its own beside two names, narrower than the longest names of maps
test('the map’s cell grows no wider than what holds it', () => {
  const cell = /<span class="([^"]*)"><img[^>]*><span[^>]*><span[^>]*>Mishima Dojo/.exec(lineFor(2, 2))?.[1]

  expect(cell).toContain('xl:max-w-full xl:flex-none')
})

describe('the best string', () => {
  // what is cut depends on the width, so every count has to be the one for the chips beside it
  test('counts the moves it leaves out, for each number of them there is room for', () => {
    const counts = [...lineFor(1, 1).matchAll(/class="([^"]*)">\+(\d)</g)].map(([, look, count]) => [
      count,
      look?.replace(/^.*text-soft /, ''),
    ])

    expect(counts).toEqual([
      ['1', '@max-[14rem]:hidden'],
      ['2', 'hidden @min-[10.5rem]:@max-[14rem]:inline'],
      ['3', 'hidden @max-[10.5rem]:inline'],
    ])
  })

  test('takes what the name of the map leaves, so the name is never cut for it', () => {
    const cell = /<span class="([^"]*)"><img[^>]*><span[^>]*><span[^>]*>Mishima Dojo/.exec(lineFor(1, 1))?.[1]

    expect(cell).toContain('min-[90rem]:flex-none')
    expect(lineFor(1, 1)).toMatch(/class="@container min-w-0 flex-1 [^"]*max-\[90rem\]:hidden"/)
  })

  test('has room beside one face from a laptop on, beside two in the widest layout only', () => {
    expect(lineFor(1, 1)).toContain('max-[90rem]:hidden')
    expect(lineFor(2, 2)).not.toContain('max-[90rem]:hidden')
  })
})
