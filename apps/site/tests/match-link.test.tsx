import { describe, expect, test } from 'bun:test'
import type { MatchDetailContract } from '@brawltome/contracts'
import { createMemoryHistory, createRootRoute, createRouter, HeadContent, RouterProvider } from '@tanstack/react-router'
import { renderToString } from 'react-dom/server'
import { matchMeta } from '../src/components/match/link/link-meta'
import { linkWordsOf } from '../src/components/match/link/link-words'
import { momentAddress, momentMsOf, parseMoment } from '../src/components/match/link/moment-address'
import { matchDetailOf } from './match-fixtures'

type Line = { name: string; legend: string; team?: number; deaths?: number; score?: number; isWinner?: boolean }

const drawnArt = { state: 'ready', manifestUrl: null, baseUrl: null } as const
const picture = 'https://art.brawltome.app/sheets/0a595e48e9f677f4.webp'
const base = matchDetailOf('duel-a', drawnArt)

function matchOf(lines: Line[], overrides: Partial<MatchDetailContract> = {}): MatchDetailContract {
  const players = lines.map(({ name, legend, team = 0, deaths = 0, score, isWinner = false }, index) => ({
    slot: index + 1,
    brawlhallaId: 100 + index,
    name,
    team,
    legendId: 3,
    legendName: legend,
    legendKey: legend.toLowerCase(),
    kos: 0,
    deaths,
    damageDealt: 100,
    score: score ?? null,
    isWinner,
    damageTaken: 0,
    suicides: 0,
    teamKos: 0,
    clashes: 0,
    dodges: 0,
    airDodges: 0,
    jumps: 0,
    airJumps: 0,
    dashes: 0,
    dashJumps: 0,
    timeInAirMs: 0,
    timeOnGroundMs: 0,
    timeOnWallMs: 0,
    weapons: {},
  }))

  return { ...base, mapName: 'Mishima Dojo', mapPictureUrl: picture, hasTeams: false, players, ...overrides }
}

function duelOf(winner: string, loser: string): MatchDetailContract {
  return matchOf([
    { name: loser, legend: 'Lin Fei', deaths: 3 },
    { name: winner, legend: 'Priya', deaths: 1, isWinner: true },
  ])
}

const teammates = (count: number, team: number, isWinner: boolean): Line[] =>
  Array.from({ length: count }, (_, index) => ({
    name: `p${team}${index + 1}`,
    legend: 'Ada',
    team,
    deaths: isWinner ? 2 : 3,
    isWinner,
  }))

describe('what a match link says', () => {
  test('a 1v1 has the winner first, the stocks taken, the map, the queue and the legends', () => {
    expect(linkWordsOf(duelOf('Duckworth', 'HealMyPrint'))).toEqual({
      title: 'Duckworth 3–1 HealMyPrint · Mishima Dojo',
      description: 'Ranked 1v1 · Priya vs Lin Fei',
    })
  })

  test('teams stand together', () => {
    const twos = matchOf([...teammates(2, 1, false), ...teammates(2, 2, true)], { hasTeams: true })
    const threes = matchOf([...teammates(3, 1, true), ...teammates(3, 2, false)], { hasTeams: true })

    expect(linkWordsOf(twos).title).toBe('p21 & p22 6–4 p11 & p12 · Mishima Dojo')

    expect(linkWordsOf(threes)).toEqual({
      title: 'p11, p12 & p13 9–6 p21, p22 & p23 · Mishima Dojo',
      description: 'Ranked 3v3 · Ada, Ada & Ada vs Ada, Ada & Ada',
    })
  })

  test('a timed free for all names its winner, and has the points beside the legends', () => {
    const match = matchOf(
      [
        { name: 'Da Pear', legend: 'Petra', score: 89 },
        { name: 'cyclones500', legend: 'Seven', score: 106, isWinner: true },
        { name: 'AhmedRedmi', legend: 'Val', score: 41 },
      ],
      { isRanked: false, queue: 'other', modeName: 'Timed', stocks: 0 },
    )

    expect(linkWordsOf(match)).toEqual({
      title: 'cyclones500 beat Da Pear & AhmedRedmi · Mishima Dojo',
      description: 'Unranked FFA · Seven 106, Petra 89, Val 41',
    })
  })

  test('nobody beat anyone when the first place is shared', () => {
    const lines = ['a', 'b', 'c'].map((name) => ({ name, legend: 'Ada', deaths: 2, isWinner: name !== 'c' }))

    expect(linkWordsOf(matchOf(lines)).title).toBe('a, b & c · Mishima Dojo')
  })

  test('a full room is counted, not listed', () => {
    const lines = Array.from({ length: 8 }, (_, index) => ({ name: `p${index}`, legend: 'Ada', isWinner: index === 0 }))

    expect(linkWordsOf(matchOf(lines)).title).toBe('p0 beat p1, p2 & 5 more · Mishima Dojo')
  })

  test('a name longer than any on steam is cut', () => {
    const { title } = linkWordsOf(duelOf('😀'.repeat(200), 'b'))

    expect(title).toBe(`${'😀'.repeat(31)}… 3–1 b · Mishima Dojo`)
  })

  // a name from right to left would otherwise swap the two numbers beside it
  test('a name never turns the score around', () => {
    expect(linkWordsOf(duelOf('صاغ نس', 'b')).title).toBe('\u2068صاغ نس\u2069 3–1 b · Mishima Dojo')
    expect(linkWordsOf(duelOf('a\u202Eb\u0000', 'c')).title).toBe('ab 3–1 c · Mishima Dojo')
  })
})

describe('the address of a moment', () => {
  test('is exact enough to open on the same frame, and reads back as it was written', () => {
    for (const step of [1, 77, 5082]) {
      const timeMs = step * 16
      const address = new URL(momentAddress('https://brawltome.app', 'x', timeMs))
      const read = momentMsOf(parseMoment(Number(address.searchParams.get('t'))), 100_000)

      expect(Math.round((read ?? 0) / 16)).toBe(step)
    }
  })

  // a replay that has played out stands on its last step, and an even number of ms can round up
  test('opens on the end when it was copied there', () => {
    for (const durationMs of [180_000, 102_096, 102_128]) {
      const address = new URL(momentAddress('https://brawltome.app', 'x', durationMs))
      const read = momentMsOf(parseMoment(Number(address.searchParams.get('t'))), durationMs)

      expect(Math.round((read ?? 0) / 16)).toBe(durationMs / 16)
      expect(read).toBeLessThanOrEqual(durationMs)
    }
  })

  test('is the match’s own at its start', () => {
    expect(momentAddress('https://brawltome.app', 'x', 0)).toBe('https://brawltome.app/match/x')
  })

  test('is left alone once the match was over', () => {
    expect(momentMsOf(90, 80_000)).toBeNull()
    expect(momentMsOf(undefined, 80_000)).toBeNull()
    expect(momentMsOf(79, 80_000)).toBe(79_000)
  })
})

type Tag = Record<string, string>

function contentsOf(match: MatchDetailContract): Tag {
  return Object.fromEntries(
    matchMeta(match).flatMap((tag) =>
      'content' in tag ? [['property' in tag ? tag.property : tag.name, tag.content]] : [],
    ),
  )
}

describe('the tags of a match link', () => {
  test('have the address and the map’s picture with their host', () => {
    expect(contentsOf(duelOf('a', 'b'))).toMatchObject({
      'og:url': `https://brawltome.app/match/${base.id}`,
      'og:title': 'a 3–1 b · Mishima Dojo',
      'og:image': picture,
      'twitter:image': picture,
      'twitter:card': 'summary_large_image',
    })
  })

  test('lead to the moment the link was to', () => {
    const tags = matchMeta(duelOf('a', 'b'), 83_460)

    expect(tags).toContainEqual({ property: 'og:url', content: `https://brawltome.app/match/${base.id}?t=83.46` })

    expect(tags).toContainEqual({
      property: 'og:description',
      content: 'Ranked 1v1 · Priya vs Lin Fei · at 1:23',
    })
  })

  test('make a small card of a match whose map has no picture', () => {
    const tags = contentsOf({ ...duelOf('a', 'b'), mapPictureUrl: null })

    expect(tags['twitter:card']).toBe('summary')
    expect(tags).not.toHaveProperty('og:image')
  })

  // a match that is read again when somebody opens it has no insights and no timeline yet
  test('are the same while the replay is still being read', () => {
    const match = duelOf('a', 'b')

    expect(matchMeta({ ...match, insights: null, timelinePath: null, playbackPath: null })).toEqual(matchMeta(match))
  })

  test('a name with html in it stays text', async () => {
    const name = '</title><script>alert("1")</script>'
    const rootRoute = createRootRoute({ head: () => ({ meta: matchMeta(duelOf(name, 'b')) }), component: HeadContent })
    const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory(), isServer: true })

    await router.load()

    const html = renderToString(<RouterProvider router={router} />)

    expect(html).toContain('og:title')
    expect(html).not.toContain('<script>alert')
    expect(html).not.toContain('content="</title>')
    expect(html.match(/<\/title>/g)).toHaveLength(1)
  })
})
