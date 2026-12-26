import { afterEach, beforeEach, describe, expect, mock, setSystemTime, spyOn, test } from 'bun:test'
import { ladderModes } from '@brawltome/contracts'
import { loadPlayer as loadPlayerWith } from '../src/server/load-player'
import { siteTelemetry } from '../src/server/telemetry'
import { oneVsOneStanding, publicPlayer, rankedWith } from './player-answer'
import { ladderAnswerOf, laddersOf, regionLadder } from './stats-fixtures'

const apiUrl = 'http://api.test'
const observedAt = '2026-11-01T12:00:00.000Z'
const originalFetch = globalThis.fetch
const originalApiUrl = process.env.INTERNAL_API_URL
const originalSecret = process.env.INTERNAL_API_SECRET

// assigning undefined would store the text "undefined"
function restoreSetting(name: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[name]
  } else {
    process.env[name] = value
  }
}

const known = publicPlayer(7, { name: 'Seven', otherNames: ['Old Seven'] })
const clan = { clanId: 42, clanName: 'Valhalla' }

const seasons = [
  { season: 39, startsAt: '1970-01-01T00:00:00.000Z' },
  { season: 43, startsAt: '2026-10-01T00:00:00.000Z' },
]

const standing = { rating: 2100, peakRating: 2200, tier: 'Diamond', wins: 10, games: 20 }

const ranked = {
  brawlhallaId: 7,
  checkedAt: observedAt,
  lastSuccessAt: observedAt,
  freshness: 'fresh',
  freshForSeconds: 3600,
  sparsePulse: null,
  snapshot: {
    oneVsOne: { ...standing, region: 'EU', globalRank: 900, regionRank: 50 },
    rankedLegends: [],
    mainLegend: null,
    fixedTeams: [],
    soloQueue: [],
    ratingHistory: [],
    observedRatingDirection: null,
  },
}

const esportsPath = '/players/7/esports'
const historyPath = '/players/7/history?season=43'
const skinsPath = '/last-skins?ids=7'
const matchesPath = '/players/7/matches?limit=50'
const placesPath = '/players/7/legend-places'
const esportsProfile = { earnings: 1200, rankings: [], results: [] }

const adaPlace = {
  legend: { id: 14, name: 'Ada' },
  rank: { region: 3, global: 7 },
  region: 'EU',
  rating: 1979,
  peakRating: 2002,
  tier: 'Diamond',
  wins: 92,
  games: 171,
  seenAt: observedAt,
}

const ladders = [
  { mode: '1v1', partner: null, before: null, points: [], sessions: [] },
  { mode: 'solo2v2', partner: null, before: null, points: [], sessions: null },
]

function playerAnswer(changes: Parameters<typeof publicPlayer>[1]) {
  return { status: 200, body: { season: 43, player: { ...known, ...changes } } }
}

type Answers = Record<string, { status: number; body: unknown }>

function healthyAnswers(): Answers {
  return {
    '/players/7': { status: 200, body: { season: 43, player: known } },
    '/players/7/ranked': { status: 200, body: ranked },
    '/players/7/career': { status: 200, body: null },
    '/players/7/clan': { status: 200, body: clan },
    '/seasons': { status: 200, body: seasons },
    [esportsPath]: { status: 200, body: { profile: null, freshness: 'fresh' } },
    [historyPath]: { status: 200, body: { season: 43, ladders } },
    [matchesPath]: { status: 200, body: { matches: [], nextCursor: null } },
    [placesPath]: { status: 200, body: { season: 43, seasonStartedAt: observedAt, places: [adaPlace] } },
    [skinsPath]: { status: 200, body: { skins: [{ brawlhallaId: 7, legendKey: 'nix', skinId: 351 }] } },
  }
}

function stubApi(answers: Answers): string[] {
  const paths: string[] = []

  const stub = async (input: string | URL | Request) => {
    const path = String(input).replace(`${apiUrl}/v1`, '')
    const answer = answers[path] ?? { status: 404, body: {} }

    paths.push(path)

    return new Response(JSON.stringify(answer.body), { status: answer.status })
  }

  globalThis.fetch = mock(stub) as unknown as typeof fetch

  return paths
}

const damage = { damage: '0', kos: 0 }

function careerLegend(legendNameKey: string, xp: number) {
  const played = { level: 0, xpPercentage: 0, games: 0, wins: 0, matchTime: 0 }
  const fights = { kos: 0, falls: 0, suicides: 0, teamKos: 0, damageDealt: '0', damageTaken: '0' }
  const weapon = { ...damage, heldTime: 0 }
  const damages = { unarmed: damage, thrownItem: damage, gadgets: damage, weaponOne: weapon, weaponTwo: weapon }

  return { legendId: 3, legendNameKey, xp, ...played, ...fights, ...damages }
}

function careerOf(xpByLegend: Record<string, number>) {
  const gadgetDamage = { damageBomb: '0', damageMine: '0', damageSpikeball: '0', damageSidekick: '0' }
  const gadgetKos = { bombKos: 0, mineKos: 0, spikeballKos: 0, sidekickKos: 0, snowballKos: 0, snowballHits: 0 }

  return {
    brawlhallaId: 7,
    checkedAt: observedAt,
    lastSuccessAt: observedAt,
    snapshotSource: 'v0-player-snapshot',
    freshness: 'fresh',
    freshForSeconds: 43_200,
    snapshot: {
      guild: null,
      account: { xp: 0, level: 0, xpPercentage: 0 },
      combat: { games: 0, wins: 0, matchTime: 0, ...gadgetDamage, ...gadgetKos },
      legends: Object.entries(xpByLegend).map(([key, xp]) => careerLegend(key, xp)),
      weapons: [],
    },
  }
}

// answers every path but silentPath, which hangs until the caller stops waiting
function stubApiSilentAt(silentPath: string) {
  const ladderAnswers = ladderModes.map((mode) => [`/ladders/${mode}`, { status: 200, body: ladderAnswerOf(mode, {}) }])

  const answers: Answers = { ...healthyAnswers(), ...Object.fromEntries(ladderAnswers) }

  const stub = (input: string | URL | Request, init?: RequestInit) => {
    const path = String(input).replace(`${apiUrl}/v1`, '')
    const answer = answers[path] ?? { status: 404, body: {} }

    if (path !== silentPath) {
      return Promise.resolve(new Response(JSON.stringify(answer.body), { status: answer.status }))
    }

    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
    })
  }

  globalThis.fetch = mock(stub) as unknown as typeof fetch
}

function failing(path: string): Answers {
  return { ...healthyAnswers(), [path]: { status: 503, body: { secret: 'upstream detail' } } }
}

const euLadder = regionLadder('1v1', 'EU', { 1500: 40, 1700: 10 })

const euTeams = regionLadder('2v2', 'EU', { 1500: 7 })
const brazilSolo = regionLadder('solo2v2', 'BRZ', { 1500: 9 })

const currentLadders = {
  '1v1': laddersOf([regionLadder('1v1', 'BRZ', { 1500: 9 }), euLadder]),
  '2v2': laddersOf([regionLadder('2v2', 'BRZ', { 1500: 8 }), euTeams]),
  solo2v2: laddersOf([brazilSolo]),
}

const noLadders = { '1v1': null, '2v2': null, solo2v2: null }

type FixedTeam = { partnerId: number; rating: number }

// player 7 with these teams on their profile
function rankedWithTeams(teams: FixedTeam[]) {
  const fixedTeams = teams.map(({ partnerId, rating }) => ({
    ...standing,
    brawlhallaIdOne: 7,
    brawlhallaIdTwo: partnerId,
    teamName: 'Seven+Partner',
    region: 'EU',
    globalRank: null,
    rating,
  }))

  return { status: 200, body: { ...ranked, snapshot: { ...ranked.snapshot, fixedTeams } } }
}

function seenTeam(partnerId: number, changes: Partial<typeof oneVsOneStanding> = {}) {
  const { rank: _, ...seen } = { ...oneVsOneStanding, ...changes }

  return { partner: { brawlhallaId: partnerId, name: 'Partner' }, ...seen }
}

// the page keeps its copy of the ladders between visits, which would leak from one test into the next
const loadPlayer = (playerId: number) => loadPlayerWith(playerId, async () => currentLadders)

describe('loadPlayer', () => {
  beforeEach(() => {
    process.env.INTERNAL_API_URL = apiUrl
    process.env.INTERNAL_API_SECRET = 'test-secret'
    spyOn(siteTelemetry.logger, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    restoreSetting('INTERNAL_API_URL', originalApiUrl)
    restoreSetting('INTERNAL_API_SECRET', originalSecret)
    mock.restore()
  })

  test('reads every part of the page', async () => {
    const paths = stubApi(healthyAnswers())

    await loadPlayer(7)

    expect(paths.sort()).toEqual(Object.keys(healthyAnswers()).sort())
  })

  test('returns the player in the page shape', async () => {
    stubApi(healthyAnswers())

    const page = await loadPlayer(7)

    expect(page?.player).toMatchObject({ brawlhallaId: 7, name: 'Seven', aliases: ['Old Seven'], clan })
    expect(page?.player.bestLegendNameKey).toBe('bodvar')
    expect(page?.seasonStarts).toEqual(seasons)
  })

  test('shows the legend with the most XP of their career, in the skin they wore last on it', async () => {
    stubApi({ ...healthyAnswers(), '/players/7/career': { status: 200, body: careerOf({ bodvar: 10, nix: 20 }) } })

    expect((await loadPlayer(7))?.player).toMatchObject({ bestLegendNameKey: 'nix', lastSkinId: 351 })
  })

  test('returns null for a player we never saw, which is no error', async () => {
    const neverSeen = { status: 404, body: {} }

    stubApi({ ...healthyAnswers(), '/players/7': neverSeen, [placesPath]: neverSeen })

    expect(await loadPlayer(7)).toBeNull()
    expect(siteTelemetry.logger.error).not.toHaveBeenCalled()
  })

  test('returns null for a player we only know by id', async () => {
    stubApi({ ...healthyAnswers(), '/players/7': playerAnswer({ name: null }) })

    expect(await loadPlayer(7)).toBeNull()
  })

  test('loads a player known only by name', async () => {
    stubApi({ ...healthyAnswers(), '/players/7/ranked': { status: 200, body: null } })

    const page = await loadPlayer(7)

    expect(page?.player.currentSeason).toBeNull()
    expect(page?.player.career).toBeNull()
  })

  test.each(['/players/7', '/players/7/ranked', '/players/7/career'])(
    'a failed %s fails the page with a fixed message',
    async (path) => {
      stubApi(failing(path))

      expect(loadPlayer(7)).rejects.toThrow(/^load player 7: the player could not be read$/)
    },
  )

  test('a failed clan read leaves the player without a guild', async () => {
    stubApi(failing('/players/7/clan'))

    expect((await loadPlayer(7))?.player.clan).toBeNull()
  })

  test('a failed season read leaves no seasons', async () => {
    stubApi(failing('/seasons'))

    expect((await loadPlayer(7))?.seasonStarts).toEqual([])
  })

  test("fills the ranks with the player's place on the boards", async () => {
    const ranked = rankedWith({ rank: { global: 184, region: 61 } })

    stubApi({ ...healthyAnswers(), '/players/7': playerAnswer({ ranked }) })

    expect((await loadPlayer(7))?.player.currentSeason?.snapshot?.oneVsOne).toMatchObject({
      globalRank: 184,
      regionRank: 61,
    })
  })

  test("returns the 1v1 ladder of the player's region", async () => {
    stubApi(healthyAnswers())

    expect((await loadPlayer(7))?.homeLadders).toEqual({
      ...noLadders,
      '1v1': { mode: '1v1', region: 'EU', players: euLadder.players },
    })
  })

  test('returns the ladders of their best team and of solo queue, each of its own region', async () => {
    const { rank: _, ...soloTwoVsTwo } = { ...oneVsOneStanding, region: 'BRZ' }

    stubApi({
      ...healthyAnswers(),
      '/players/7': playerAnswer({ ranked: { oneVsOne: null, twoVsTwo: [seenTeam(8)], soloTwoVsTwo } }),
      '/players/7/ranked': rankedWithTeams([{ partnerId: 8, rating: 1900 }]),
    })

    expect((await loadPlayer(7))?.homeLadders).toEqual({
      '1v1': null,
      '2v2': { mode: '2v2', region: 'EU', players: euTeams.players },
      solo2v2: { mode: 'solo2v2', region: 'BRZ', players: brazilSolo.players },
    })
  })

  test.each([
    ['who only has a best team from an earlier season on their profile', 9, seenTeam(8)],
    ['whose best team last played in an earlier season', 8, seenTeam(8, { season: 42 })],
  ])('returns no 2v2 ladder for a player %s', async (_who, bestPartnerId, team) => {
    stubApi({
      ...healthyAnswers(),
      '/players/7': playerAnswer({ ranked: { oneVsOne: null, twoVsTwo: [team], soloTwoVsTwo: null } }),
      '/players/7/ranked': rankedWithTeams([{ partnerId: bestPartnerId, rating: 2300 }]),
    })

    expect((await loadPlayer(7))?.homeLadders).toEqual(noLadders)
  })

  test('returns no solo queue ladder for a standing from an earlier season', async () => {
    const { rank: _, ...soloTwoVsTwo } = { ...oneVsOneStanding, region: 'BRZ', season: 42 }

    stubApi({
      ...healthyAnswers(),
      '/players/7': playerAnswer({ ranked: { oneVsOne: null, twoVsTwo: [], soloTwoVsTwo } }),
    })

    expect((await loadPlayer(7))?.homeLadders).toEqual(noLadders)
  })

  test('keeps the other ladders when one could not be read', async () => {
    stubApi(healthyAnswers())

    const page = await loadPlayerWith(7, async () => ({ ...currentLadders, '2v2': null }))

    expect(page?.homeLadders['1v1']).not.toBeNull()
  })

  test.each([
    ['whose last standing is from an earlier season', rankedWith({ season: 42 })],
    ['who was never on the ladder', rankedWith(null)],
    ['from a region without a ladder', rankedWith({ region: 'SEA' })],
  ])('returns no ladder for a player %s', async (_who, ranked) => {
    stubApi({ ...healthyAnswers(), '/players/7': playerAnswer({ ranked }) })

    expect((await loadPlayer(7))?.homeLadders).toEqual(noLadders)
  })

  test('returns no ladder on the first day of a season, while it still fills', async () => {
    stubApi(healthyAnswers())

    try {
      setSystemTime(new Date('2026-12-17T13:59:00.000Z'))
      expect((await loadPlayer(7))?.homeLadders).toEqual(noLadders)

      setSystemTime(new Date('2026-12-17T14:01:00.000Z'))
      expect((await loadPlayer(7))?.homeLadders['1v1']).not.toBeNull()
    } finally {
      setSystemTime()
    }
  })

  test('loads the page without a ladder when they could not be read', async () => {
    stubApi(healthyAnswers())

    expect(await loadPlayerWith(7, async () => noLadders)).toMatchObject({
      player: { name: 'Seven' },
      homeLadders: noLadders,
    })
  })

  test('a player who is on no board has no ranks', async () => {
    stubApi(healthyAnswers())

    expect((await loadPlayer(7))?.player.currentSeason?.snapshot?.oneVsOne).toMatchObject({
      rating: 2100,
      globalRank: null,
      regionRank: null,
    })
  })

  test('has their places on the legend boards, and loads without them when that read fails', async () => {
    stubApi(healthyAnswers())
    expect((await loadPlayer(7))?.legendPlaces).toEqual([adaPlace])

    stubApi(failing(placesPath))
    expect(await loadPlayer(7)).toMatchObject({ player: { name: 'Seven' }, legendPlaces: [] })
  })

  test('a place brings the rating it is by', async () => {
    stubApi(healthyAnswers())

    expect((await loadPlayer(7))?.rankedLegends).toMatchObject([{ legendNameKey: 'ada', rating: 1979 }])
  })

  test("returns the player's esports profile", async () => {
    stubApi({
      ...healthyAnswers(),
      [esportsPath]: { status: 200, body: { profile: esportsProfile, freshness: 'fresh' } },
    })

    expect((await loadPlayer(7))?.player.esports).toEqual(esportsProfile)
  })

  test('a failed esports read loads the page without esports', async () => {
    stubApi(failing(esportsPath))

    const page = await loadPlayer(7)

    expect(page?.player.name).toBe('Seven')
    expect(page?.player.esports).toBeNull()
  })

  test('returns the 2v2 ladders of a season, the profile has 1v1', async () => {
    stubApi(healthyAnswers())

    const ladderSeasons = (await loadPlayer(7))?.ladderSeasons

    expect(ladderSeasons?.map(({ season, ladders: [ladder] }) => [season, ladder?.mode])).toEqual([[43, 'solo2v2']])
  })

  test('reads the ladders from season 42 on', async () => {
    const paths = stubApi({
      ...healthyAnswers(),
      '/seasons': {
        status: 200,
        body: [...seasons.slice(0, 1), { season: 42, startsAt: '2026-07-01T00:00:00.000Z' }, ...seasons.slice(1)],
      },
      '/players/7/history?season=42': { status: 200, body: { season: 42, ladders } },
    })

    expect((await loadPlayer(7))?.ladderSeasons.map(({ season }) => season)).toEqual([42, 43])
    expect(paths).not.toContain('/players/7/history?season=39')
  })

  test('a failed season leaves the other ones', async () => {
    stubApi({
      ...healthyAnswers(),
      '/seasons': {
        status: 200,
        body: [...seasons.slice(0, 1), { season: 42, startsAt: '2026-07-01T00:00:00.000Z' }, ...seasons.slice(1)],
      },
      '/players/7/history?season=42': { status: 503, body: {} },
    })

    expect((await loadPlayer(7))?.ladderSeasons.map(({ season }) => season)).toEqual([43])
  })

  test('a player who was never on a ladder is no error', async () => {
    stubApi({ ...healthyAnswers(), [historyPath]: { status: 404, body: {} } })

    expect((await loadPlayer(7))?.ladderSeasons).toEqual([])
    expect(siteTelemetry.logger.error).not.toHaveBeenCalled()
  })

  test('a failed history read loads the page without it', async () => {
    stubApi(failing(historyPath))

    expect(await loadPlayer(7)).toMatchObject({ player: { name: 'Seven' }, ladderSeasons: [] })
  })

  test('a failed matches read loads the page without them', async () => {
    stubApi(failing(matchesPath))

    expect(await loadPlayer(7)).toMatchObject({ player: { name: 'Seven' }, matches: { matches: [], nextCursor: null } })
  })

  test('ladders without an answer hold the page up for 3 s at most', async () => {
    stubApiSilentAt('/ladders/1v1')

    const startedAt = performance.now()
    const page = await loadPlayerWith(7)
    const waitedMs = performance.now() - startedAt

    expect(page).toMatchObject({ player: { name: 'Seven' }, homeLadders: noLadders })
    expect(waitedMs).toBeGreaterThan(2_500)
    expect(waitedMs).toBeLessThan(4_000)
  }, 6_000)

  test.each([esportsPath, historyPath, placesPath])(
    'a %s without an answer holds the page up for 3 s at most',
    async (path) => {
      stubApiSilentAt(path)

      const startedAt = performance.now()
      const page = await loadPlayer(7)
      const waitedMs = performance.now() - startedAt

      expect(page?.player.name).toBe('Seven')
      expect(page?.player.esports).toBeNull()
      expect(waitedMs).toBeLessThan(4_000)
    },
    6_000,
  )
})
