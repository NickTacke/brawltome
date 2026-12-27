import { describe, expect, test } from 'bun:test'
import type { MatchDetailContract, MatchSummaryContract, MyReplayContract } from '@brawltome/contracts'
import type { ReactNode } from 'react'
import { MatchesView } from '../src/components/matches/MatchesView'
import { MatchView } from '../src/components/matches/MatchView'
import type { ListMatch, MatchesPage } from '../src/components/matches/matches-model'
import { replayStatusText } from '../src/components/matches/matches-model'
import { matchPlayer, matchSummary } from './match-summary'
import { renderAtAddress } from './render-in-router'

const renderInRouter = (element: ReactNode, address = '/matches') => renderAtAddress(address, element)

function upload(overrides: Partial<MyReplayContract>): MyReplayContract {
  return {
    uploadId: '0b0c8f3e-1111-4a6b-9f00-123456789abc',
    fileName: '[11.00] BigCrystalTemple.replay',
    status: 'waiting',
    rejection: null,
    matchId: null,
    createdAt: '2026-11-13T20:00:00.000Z',
    ...overrides,
  }
}

const match: MatchDetailContract = {
  id: '6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e6f',
  patch: '11.00',
  mapName: 'Big Crystal Temple',
  modeName: 'Stock',
  isRanked: true,
  isCustom: false,
  durationMs: 187000,
  parsedAt: '2026-11-13T20:00:00.000Z',
  mapPictureUrl: null,
  queue: 'ranked',
  hasTeams: false,
  hasTeamDamage: false,
  stocks: 3,
  isReliable: true,
  failedChecks: [],
  players: [1, 2].map((slot) => ({
    slot,
    brawlhallaId: 1000 + slot,
    name: slot === 1 ? 'Alpha' : 'Bravo',
    team: 0,
    legendId: 65,
    legendName: 'Imugi',
    legendKey: 'imugi',
    isWinner: slot === 1,
    damageDealt: 322.22,
    damageTaken: 547.65,
    kos: 1,
    deaths: 4,
    suicides: 0,
    teamKos: 0,
    clashes: 1,
    dodges: 8,
    airDodges: 7,
    jumps: 105,
    airJumps: 70,
    dashes: 19,
    dashJumps: 1,
    timeInAirMs: 122256,
    timeOnGroundMs: 29520,
    timeOnWallMs: 1600,
    score: 38,
    weapons: {},
  })),
  replay: { available: true, patch: '11.00', fileName: '[11.00] BigCrystalTemple.replay' },
  insights: null,
  art: { state: 'none', manifestUrl: null, baseUrl: null },
  playbackPath: null,
  timelinePath: null,
}

function summary(overrides: Partial<MatchSummaryContract> = {}): MatchSummaryContract {
  const players = [
    matchPlayer(1001, { slot: 1, name: 'Alpha', kos: 2, damageDealt: 250 }),
    matchPlayer(1002, { slot: 2, name: 'Bravo', damageDealt: 250, isWinner: false }),
  ]

  return matchSummary(match.id, players, {
    patch: '11.01',
    parsedAt: '2026-11-18T21:48:00.000Z',
    mapPictureUrl: 'https://art.brawltome.app/sheets/0a595e48e9f677f4.webp',
    ...overrides,
  })
}

const loadedAt = '2026-11-18T22:00:00.000Z'
const emptyRecord = { games: 0, wins: 0, draws: 0, lastParsedAt: null, legends: [] }

const yourMatches = {
  player: { brawlhallaId: 1002, name: 'Bravo' },
  record: { ...emptyRecord, games: 1, lastParsedAt: '2026-11-18T21:48:00.000Z' },
  matches: [summary()],
  nextCursor: null,
}

function signedInPage(overrides: Partial<Extract<MatchesPage, { kind: 'signedIn' }>> = {}): MatchesPage {
  return {
    kind: 'signedIn',
    replays: [],
    mine: yourMatches,
    recent: { matches: [summary()], nextCursor: 'next' },
    older: null,
    loadedAt,
    ...overrides,
  }
}

describe('the matches page', () => {
  test('signed out, it lists everyone’s latest matches and offers sign-in', async () => {
    const recent = { matches: [summary()], nextCursor: null }
    const page: MatchesPage = { kind: 'signedOut', signInUrl: 'https://api.test/auth/discord/login', recent, loadedAt }

    const html = await renderInRouter(<MatchesView page={page} />)

    expect(html).toContain('href="https://api.test/auth/discord/login"')
    expect(html).toContain(`href="/match/${match.id}"`)
    expect(html).toContain('Mishima Dojo')
    expect(html).toContain('>12m ago<')
    expect(html).not.toContain('type="file"')
    expect(html).not.toContain('Yours')
  })

  test('without a linked player or an upload, it lists everyone’s matches and takes replays', async () => {
    const mine = { player: null, record: emptyRecord, matches: [], nextCursor: null }
    const html = await renderInRouter(<MatchesView page={signedInPage({ mine })} />)

    expect(html).toContain('type="file"')
    expect(html).toContain(`href="/match/${match.id}"`)
    expect(html).not.toContain('>Yours<')
    expect(html).not.toContain('Steam')
  })

  test('without a linked player, it lists what they uploaded under who played it', async () => {
    const mine = { player: null, record: emptyRecord, others: 1, matches: [summary()], nextCursor: null }
    const html = await renderInRouter(<MatchesView page={signedInPage({ mine })} />)

    expect(html).toContain('>Yours</a>')
    expect(html).toMatch(/<h2[^>]*>.*Alpha.*<\/h2>/s)
  })

  test('with a verified player, it lists their matches from their side, with the result', async () => {
    const html = await renderInRouter(<MatchesView page={signedInPage()} />)

    expect(html).toContain('type="file"')
    expect(html).toContain('Ranked 1v1')
    expect(html).toContain('>1–3<')
    expect(html).not.toContain('Show more')
  })

  test('everyone’s matches are one choice away, read from the winner’s side', async () => {
    const html = await renderInRouter(<MatchesView page={signedInPage()} list="everyone" />)

    expect(html).toContain('>3–1<')
    expect(html).toContain('Show more')
  })

  test('a session tells its record, unless it is one match or may go on behind Show more', async () => {
    const two = [summary(), summary({ id: '6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e70' })]

    const listed = (matches: Array<ReturnType<typeof summary>>, nextCursor: string | null) =>
      renderInRouter(<MatchesView page={signedInPage({ mine: { ...yourMatches, matches, nextCursor } })} />)

    expect(await listed(two, null)).toContain('>2L<')
    expect(await listed(two, 'next')).not.toContain('>2L<')
    expect(await listed([summary()], null)).not.toContain('>1L<')
  })

  test('a sitting that may go on behind Show more tells no record yet', async () => {
    const matches = [summary(), summary({ id: '6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e70' })]

    const listed = (nextCursor: string | null) =>
      renderInRouter(<MatchesView page={signedInPage({ recent: { matches, nextCursor } })} list="everyone" />)

    expect(await listed('next')).not.toContain('>2W<')
    expect(await listed(null)).toContain('>2W<')
  })

  test('a player’s best string stands with their match', async () => {
    const [alpha, bravo] = summary().players

    if (!alpha || !bravo) {
      throw new Error('the match has two players')
    }

    const bestString = {
      damage: 48,
      moves: ['Down light', 'ModeSwapAirSide'].map((move) => ({ move, weapon: 'Sword' })),
    }

    const mine = { ...yourMatches, matches: [summary({ players: [alpha, { ...bravo, bestString }] })] }

    const html = await renderInRouter(<MatchesView page={signedInPage({ mine })} />)

    expect(html).toContain('dLight')
    expect(html).toContain('sAir')
    expect(html).toContain('Best string · 48')
  })

  test('one queue and one list are marked as the current ones', async () => {
    const view = <MatchesView page={signedInPage()} list="everyone" filter={{ queue: '2v2' }} />

    const html = await renderInRouter(view, '/matches?list=everyone&queue=2v2')
    const current = [...html.matchAll(/<a[^>]*aria-current="page"[^>]*>([^<]*)</g)].map(([, label]) => label)

    expect(current).toEqual(['Everyone', '2v2'])
  })

  test('everyone’s list has a switch for unranked matches, and their own list none', async () => {
    const switchIn = async (view: ReactNode, address: string) => {
      const html = await renderInRouter(view, address)

      return /<button[^>]*aria-pressed="(\w+)"[^>]*>Unranked</.exec(html)?.[1]
    }

    const page = signedInPage()
    const everyones = '/matches?list=everyone'
    const shown = <MatchesView page={page} list="everyone" filter={{ unranked: 'shown' }} />

    expect(await switchIn(<MatchesView page={page} list="everyone" />, everyones)).toBe('false')
    expect(await switchIn(shown, `${everyones}&unranked=shown`)).toBe('true')

    // none of these is ranked, so the list has the unranked ones anyway
    const freeForAll = <MatchesView page={page} list="everyone" filter={{ queue: 'ffa' }} />

    expect(await switchIn(freeForAll, `${everyones}&queue=ffa`)).toBeUndefined()
    expect(await switchIn(<MatchesView page={page} list="yours" />, '/matches?list=yours')).toBeUndefined()
  })

  test('unranked matches stand in the list like any other, once they are asked for', async () => {
    const recent = { matches: [summary({ isRanked: false, queue: 'unranked' })], nextCursor: null }
    const page = signedInPage({ recent })

    const html = await renderInRouter(
      <MatchesView page={page} list="everyone" filter={{ unranked: 'shown' }} />,
      '/matches?list=everyone&unranked=shown',
    )

    expect(html).toContain('Unranked 1v1')
  })

  test('a queue without matches says which one', async () => {
    const mine = { ...yourMatches, matches: [] }

    const html = await renderInRouter(<MatchesView page={signedInPage({ mine })} filter={{ queue: '2v2' }} />)

    expect(html).toContain('No 2v2 matches yet.')
  })

  test('your list without matches leads to everyone’s, with the same queue and search', async () => {
    const mine = { ...yourMatches, matches: [] }
    const page = signedInPage({ mine })

    const queue = await renderInRouter(<MatchesView page={page} filter={{ queue: 'ffa' }} />)
    const search = await renderInRouter(<MatchesView page={page} filter={{ q: 'ember' }} />)

    expect(queue).toMatch(/<a [^>]*href="\/matches\?[^"]*list=everyone[^>]*>Everyone’s FFA<\/a>/)
    expect(search).toContain('>Everyone’s matches</a>')
  })

  test('and leads nowhere when everyone’s is as empty', async () => {
    const nothing = { matches: [], nextCursor: null }
    const page = signedInPage({ mine: { ...yourMatches, matches: [] }, recent: nothing })

    for (const list of ['yours', 'everyone'] as const) {
      const html = await renderInRouter(<MatchesView page={page} list={list} filter={{ queue: 'ffa' }} />)

      expect(html).toContain('No FFA matches yet.')
      expect(html).not.toContain('Everyone’s')
    }
  })

  test('with no matches yet, it shows where to drop replays and where the game keeps them', async () => {
    const mine = { ...yourMatches, record: emptyRecord, matches: [] }
    const recent = { matches: [], nextCursor: null }

    const html = await renderInRouter(<MatchesView page={signedInPage({ mine, recent })} />)

    expect(html).toContain('Drop your replays here')
    expect(html).toContain('BrawlhallaReplays, in your user folder')
    expect(html).toContain('No matches yet')
  })

  test('uploads still being read, and ones that failed in the last hour, are listed with plain reasons', async () => {
    const replays = [
      upload({ status: 'parsing', createdAt: '2026-11-18T21:59:00.000Z' }),
      upload({
        uploadId: '0b0c8f3e-2222-4a6b-9f00-123456789abc',
        status: 'rejected',
        rejection: 'patch-not-supported',
        fileName: '[10.09] Old.replay',
        createdAt: '2026-11-18T21:10:00.000Z',
      }),
      upload({
        uploadId: '0b0c8f3e-3333-4a6b-9f00-123456789abc',
        status: 'rejected',
        rejection: 'not-a-replay',
        fileName: 'this-evening.replay',
        createdAt: '2026-11-18T20:50:00.000Z',
      }),
    ]

    const html = await renderInRouter(<MatchesView page={signedInPage({ replays })} />)

    expect(html).toContain('Reading…')
    expect(html).toContain('Patch too old')
    expect(html).not.toContain('this-evening')
  })

  test('a match just uploaded has a link above the list, unless it leads the list anyway', async () => {
    const [leading, old, lastWeeks] = ['1', '2', '3'].map((digit) => `6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e7${digit}`)

    const done = (matchId: string | undefined, fileName: string, createdAt: string) =>
      upload({ uploadId: matchId, matchId: matchId ?? null, fileName, status: 'done', createdAt })

    const replays = [
      done(leading, '[11.02] Leading.replay', '2026-11-18T21:59:00.000Z'),
      done(old, '[8.03] SmallBrawlhaven.replay', '2026-11-18T21:59:00.000Z'),
      done(lastWeeks, '[11.02] LastWeek.replay', '2026-11-10T21:59:00.000Z'),
    ]

    const mine = { ...yourMatches, matches: [summary({ id: leading }), summary(), summary({ id: old })] }
    const html = await renderInRouter(<MatchesView page={signedInPage({ replays, mine })} />)

    expect(html).toContain('Small Brawlhaven')
    expect(html.match(/Open match/g)).toHaveLength(1)
    expect(html.match(new RegExp(`href="/match/${old}"`, 'g'))).toHaveLength(2)
  })
})

describe('a search of the matches', () => {
  const recordHtml = (wins: number, losses: number) => new RegExp(`>${wins}W<.*>${losses}L<`)
  const filter = { q: 'alpha' }

  test('shows the visitor’s own as one run, with what all of it adds up to', async () => {
    const mine = { ...yourMatches, found: { games: 70, wins: 40, draws: 1 }, nextCursor: 'next' }
    const html = await renderInRouter(<MatchesView page={signedInPage({ mine })} filter={filter} />)

    expect(html).toContain('>70 matches</h2>')
    expect(html).toMatch(recordHtml(40, 29))
    expect(html).toContain('Show more')
  })

  test('tells on its lines when each was, also to a screen reader where the one above said it', async () => {
    const matches = [summary(), summary({ id: '6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e70' })]
    const mine = { ...yourMatches, matches, found: { games: 2, wins: 0, draws: 0 } }
    const html = await renderInRouter(<MatchesView page={signedInPage({ mine })} filter={filter} />)

    expect(html.match(/>12m</g)).toHaveLength(2)
    expect(html.match(/opacity-0">12m</g)).toHaveLength(1)
  })

  test('says one match, not one matches', async () => {
    const mine = { ...yourMatches, found: { games: 1, wins: 0, draws: 0 } }

    expect(await renderInRouter(<MatchesView page={signedInPage({ mine })} filter={filter} />)).toContain(
      '>1 match</h2>',
    )
  })

  test('has no record over a single match, whose line says how it went', async () => {
    const mine = { ...yourMatches, found: { games: 1, wins: 0, draws: 0 } }
    const html = await renderInRouter(<MatchesView page={signedInPage({ mine })} filter={filter} />)

    expect(html).not.toMatch(recordHtml(0, 1))
  })

  test('says so when nothing was found, and keeps the lists there are to pick', async () => {
    const mine = { ...yourMatches, matches: [], found: { games: 0, wins: 0, draws: 0 } }
    const nothing = { matches: [], nextCursor: null }
    const page = signedInPage({ mine, recent: nothing, older: nothing })

    for (const list of ['yours', 'everyone', 'older'] as const) {
      const html = await renderInRouter(<MatchesView page={page} list={list} filter={filter} />)

      expect(html).toContain('No matches found.')
      expect(html).toContain('>Yours</a>')
      expect(html).not.toContain('Drop your replays here')
    }
  })

  test('has the field on every kind of page, with the text in it', async () => {
    const recent = { matches: [summary()], nextCursor: null }
    const signedOut: MatchesPage = { kind: 'signedOut', signInUrl: 'https://api.test/login', recent, loadedAt }

    for (const page of [signedInPage(), signedOut]) {
      const html = await renderInRouter(<MatchesView page={page} filter={filter} />, '/matches?q=alpha')

      expect(html).toMatch(/<input[^>]*type="search"[^>]*value="alpha"/)
      expect(html).not.toContain('role="combobox"')
    }
  })

  test('says out loud what it found', async () => {
    const nothing = { matches: [], nextCursor: null }
    const mine = { ...yourMatches, found: { games: 70, wins: 40, draws: 1 }, nextCursor: 'next' }
    const page = signedInPage({ mine, recent: { matches: [summary()], nextCursor: 'next' }, older: nothing })

    const statusOf = async (list: 'yours' | 'everyone' | 'older', q?: string) => {
      const html = await renderInRouter(<MatchesView page={page} list={list} filter={{ q }} />)

      return /<p role="status"[^>]*>([^<]*)</.exec(html)?.[1]
    }

    expect(await statusOf('yours', 'alpha')).toBe('70 matches found')
    expect(await statusOf('everyone', 'alpha')).toBe('More than 1 matches found')
    expect(await statusOf('older', 'alpha')).toBe('No matches found')
    expect(await statusOf('yours')).toBe('')
  })

  test('counts what you uploaded for others too, and lists it below your own', async () => {
    const [you, opponent] = summary().players.map((player, index) => ({ ...player, brawlhallaId: 90 + index }))

    const onAnAlt = summary({
      id: '6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e98',
      players: [you, opponent] as ListMatch['players'],
    })

    const found = { games: 1, wins: 1, draws: 0, others: 2 }
    const mine = { ...yourMatches, others: 5, matches: [onAnAlt, summary()], found }
    const html = await renderInRouter(<MatchesView page={signedInPage({ mine })} list="yours" filter={filter} />)

    expect(html).toContain('>3 matches found<')
    expect(html.indexOf(`href="/match/${match.id}"`)).toBeLessThan(html.indexOf(`href="/match/${onAnAlt.id}"`))
  })

  test('leaves out the links to fresh uploads', async () => {
    const id = '6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e99'
    const replays = [upload({ status: 'done', matchId: id, createdAt: '2026-11-18T21:59:00.000Z' })]
    const page = signedInPage({ replays })

    expect(await renderInRouter(<MatchesView page={page} />)).toContain('Open match')
    expect(await renderInRouter(<MatchesView page={page} filter={filter} />)).not.toContain('Open match')
  })

  test('lists what an api sends that doesn’t know of searching', async () => {
    const html = await renderInRouter(<MatchesView page={signedInPage()} filter={filter} />)

    expect(html).toContain('Mishima Dojo')
  })
})

type OlderPlayer = { name: string; deaths: number; isWinner: boolean; team?: number }

function olderMatch(place: number, players: OlderPlayer[], overrides: Partial<ListMatch> = {}): ListMatch {
  const [template] = summary().players

  if (!template) {
    throw new Error('the match has players')
  }

  return {
    ...summary(),
    id: `6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5f0${place}`,
    patch: '9.05',
    players: players.map((player, index) => ({ ...template, team: 0, ...player, slot: index + 1, brawlhallaId: null })),
    ...overrides,
  }
}

const lost = { name: 'Marrow', deaths: 3, isWinner: false }
const won = { name: 'Fenwick', deaths: 1, isWinner: true }

describe('the visitor’s older replays', () => {
  const listed = (...matches: ListMatch[]) => ({ matches, nextCursor: null })
  const tabsOf = (html: string) => [...html.matchAll(/<a[^>]*href="\/matches[^>]*>([^<]*)</g)].map(([, label]) => label)
  const queueTabs = ['All', '1v1', '2v2', 'FFA']

  // what each line says, without its tags
  const textsOf = (html: string) =>
    [...html.matchAll(/<li data-match.*?<\/li>/g)].map(([line]) =>
      line
        .replaceAll(/<[^>]+>/g, '|')
        .replaceAll(/\|+/g, '|')
        .replaceAll('&amp;', '&'),
    )

  test('are a third list for whoever has some', async () => {
    const page = signedInPage({ older: listed(olderMatch(1, [lost, won])) })
    const yours = await renderInRouter(<MatchesView page={page} />)
    const older = await renderInRouter(<MatchesView page={page} list="older" />, '/matches?list=older')

    expect(tabsOf(yours)).toEqual(['Yours', 'Everyone', 'Older replays', ...queueTabs])
    expect(yours).not.toContain('Fenwick')
    expect(older).toContain('Fenwick')
    expect(older).not.toContain('Mishima Dojo</h2>')
  })

  test('stand beside everyone’s for a visitor without matches of their own', async () => {
    const mine = { ...yourMatches, record: emptyRecord, matches: [] }
    const page = signedInPage({ mine, older: listed(olderMatch(1, [lost, won])) })

    expect(tabsOf(await renderInRouter(<MatchesView page={page} />))).toEqual([
      'Everyone',
      'Older replays',
      ...queueTabs,
    ])
  })

  test('leave the page as it is for a visitor who has none, also at the address of the list', async () => {
    const signedOut: MatchesPage = {
      kind: 'signedOut',
      signInUrl: 'https://api.test/auth/discord/login',
      recent: { matches: [summary()], nextCursor: null },
      loadedAt,
    }

    for (const page of [signedInPage(), signedOut]) {
      const asked = await renderInRouter(<MatchesView page={page} list="older" />)

      expect(asked).toBe(await renderInRouter(<MatchesView page={page} />))
      expect(asked).not.toContain('Older replays')
    }
  })

  test('have the winners first and a score for neither side, with nobody linked', async () => {
    const older = listed(olderMatch(1, [lost, won]))
    const html = await renderInRouter(<MatchesView page={signedInPage({ older })} list="older" />)

    expect(html.indexOf('Fenwick')).toBeLessThan(html.indexOf('Marrow'))
    expect(html).toContain('>3–1<')
    expect(html).not.toMatch(/text-record-(win|loss)">/)
    expect(html).not.toContain('href="/player/')
    expect(html).not.toMatch(/>\d+[WL]</)
  })

  test('show a patch on the first line of its run', async () => {
    const matches = ['9.05', '9.05', '8.03'].map((patch, place) => olderMatch(place, [lost, won], { patch }))
    const html = await renderInRouter(<MatchesView page={signedInPage({ older: listed(...matches) })} list="older" />)
    const patches = [...html.matchAll(/class="([^"]*)">Patch ([\d.]+)</g)]

    expect(patches.map(([, look, patch]) => [patch, look?.includes('opacity-0')])).toEqual([
      ['9.05', false],
      ['9.05', true],
      ['8.03', false],
    ])
  })

  test('read a draw as one', async () => {
    const drawn = olderMatch(1, [
      { name: 'Marrow', deaths: 2, isWinner: true },
      { name: 'Fenwick', deaths: 2, isWinner: true },
    ])

    const html = await renderInRouter(<MatchesView page={signedInPage({ older: listed(drawn) })} list="older" />)

    expect(html).toContain('>2–2<')
  })

  test('name partners together, and everyone in a free for all apart', async () => {
    const four = ['Marrow', 'Fenwick', 'Wren', 'Plinth']

    const matchOf = (place: number, winners: string[], overrides: Partial<ListMatch> = {}, team = (_: number) => 0) =>
      olderMatch(
        place,
        four.map((name, index) => ({ name, deaths: 1, isWinner: winners.includes(name), team: team(index) })),
        overrides,
      )

    const older = listed(
      matchOf(1, ['Wren', 'Plinth'], { hasTeams: true }, (index) => (index < 2 ? 1 : 2)),
      matchOf(2, ['Wren']),
      matchOf(3, ['Fenwick', 'Plinth']),
      matchOf(4, four),
    )

    const html = await renderInRouter(<MatchesView page={signedInPage({ older })} list="older" />)
    const [doubles, freeForAll, twoWon, allWon] = textsOf(html)

    expect(doubles).toMatch(/Wren & Plinth\|.*\|2–2\|.*Marrow & Fenwick\|/)
    expect(freeForAll).toMatch(/\|Wren\|.*\|FFA\|.*Marrow, Fenwick, Plinth\|/)
    expect(twoWon).toMatch(/\|Fenwick, Plinth\|.*\|Draw\|.*Marrow, Wren\|/)
    expect(allWon).toMatch(/\|Marrow\|.*\|Draw\|.*Fenwick, Wren, Plinth\|/)
  })

  test('say so when a queue has none, and offer more when there are', async () => {
    const none = await renderInRouter(
      <MatchesView page={signedInPage({ older: listed() })} list="older" filter={{ queue: 'ffa' }} />,
    )

    const older = { matches: [olderMatch(1, [lost, won])], nextCursor: 'next' }
    const more = await renderInRouter(<MatchesView page={signedInPage({ older })} list="older" />)

    expect(none).toContain('No older FFA replays.')
    expect(more).toContain('Show more')
  })

  test('have a link above the other lists right after the upload', async () => {
    const older = listed(olderMatch(1, [lost, won]))
    const id = older.matches[0]?.id ?? null
    const replays = [upload({ status: 'done', matchId: id, createdAt: '2026-11-18T21:59:00.000Z' })]
    const page = signedInPage({ older, replays })

    expect(await renderInRouter(<MatchesView page={page} />)).toContain('Open match')
    expect(await renderInRouter(<MatchesView page={page} list="older" />)).not.toContain('Open match')
  })
})

describe('a match page', () => {
  test('shows the map, the players with their stats, and the save button with its patch', async () => {
    const html = await renderInRouter(<MatchView match={match} />)

    expect(html).toContain('Big Crystal Temple')
    expect(html).toContain('href="/player/1001"')
    expect(html).toContain('322')
    expect(html).toContain(`href="/match/${match.id}/replay"`)
    expect(html).toContain('Plays on patch 11.00')
    expect(html).not.toContain('may be off')
  })

  test('names a player without an id, with no link to a profile', async () => {
    const players = match.players.map((player) => ({ ...player, brawlhallaId: null }))
    const html = await renderInRouter(<MatchView match={{ ...match, players }} />)

    expect(html).toContain('Alpha')
    expect(html).not.toContain('/player/')
  })

  test('says nothing about the numbers of a mode that only isn’t proven yet', async () => {
    const html = await renderInRouter(<MatchView match={{ ...match, isReliable: false, failedChecks: ['mode'] }} />)

    expect(html).not.toContain('may be off')
  })

  test('warns when the numbers could not be checked, and hides the save button once the file is gone', async () => {
    const html = await renderInRouter(
      <MatchView
        match={{ ...match, isReliable: false, failedChecks: ['damage'], replay: { ...match.replay, available: false } }}
      />,
    )

    expect(html).toContain('may be off')
    expect(html).not.toContain('/replay"')
  })
})

describe('match page wording', () => {
  test('each upload state reads plainly', () => {
    expect(replayStatusText(upload({ status: 'waiting' }))).toBe('Waiting')
    expect(replayStatusText(upload({ status: 'parsing' }))).toBe('Reading…')

    expect(replayStatusText(upload({ status: 'rejected', rejection: 'not-your-match' }))).toBe('Private match')

    expect(replayStatusText(upload({ status: 'rejected', rejection: 'game-error' }))).toBe('Couldn’t read it')
  })
})

describe('the matches page while closed', () => {
  test('shows the coming-soon page', async () => {
    const html = await renderInRouter(<MatchesView page={{ kind: 'comingSoon' }} />)

    expect(html).toContain('Coming soon')
    expect(html).not.toContain('type="file"')
  })
})
