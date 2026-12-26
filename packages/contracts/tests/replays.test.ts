import { describe, expect, test } from 'bun:test'
import {
  MAX_SEARCH_LENGTH,
  MAX_SEARCH_WORDS,
  matchDetailSchema,
  matchListInputSchema,
  matchPageInputSchema,
  matchSummarySchema,
  myMatchesSchema,
  myReplaysSchema,
  olderMatchesSchema,
  playerMatchesInputSchema,
  playerMatchesSchema,
  recentMatchesSchema,
  replayUploadInputSchema,
} from '../src/replays'

const player = {
  slot: 1,
  brawlhallaId: 1001,
  name: 'Alpha',
  team: 0,
  legendId: 65,
  legendName: 'Imugi',
  legendKey: 'imugi',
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
  weapons: { Axe: { Uses: 12 } },
  isWinner: false,
}

// a match as the api answered before it sent insights, art, playback and the full timeline
const earlierMatch = {
  id: '6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e6f',
  patch: '11.00',
  mapName: 'Big Crystal Temple',
  modeName: 'Stock',
  isRanked: true,
  isCustom: false,
  durationMs: 187000,
  parsedAt: '2026-11-13T20:00:00.000Z',
  mapPictureUrl: 'https://art.brawltome.app/sheets/0a595e48e9f677f4.webp',
  queue: 'ranked',
  hasTeams: false,
  hasTeamDamage: false,
  stocks: 3,
  isReliable: true,
  failedChecks: [],
  players: [player],
  replay: { available: true, patch: '11.00', fileName: '[11.00] BigCrystalTemple.replay' },
}

const art = {
  state: 'ready' as const,
  manifestUrl: 'https://art.brawltome.app/matches/6f9a7f4e/dev-1-lease/manifest.json',
  baseUrl: 'https://art.brawltome.app',
}

describe('match detail', () => {
  test('every answer carries insights, art, playback and the full timeline', () => {
    expect(matchDetailSchema.safeParse(earlierMatch).success).toBe(false)

    const withoutTimeline = { ...earlierMatch, insights: null, art, playbackPath: null }

    expect(matchDetailSchema.safeParse(withoutTimeline).success).toBe(false)
  })

  test('an answer with insights, art, playback and the full timeline reads', () => {
    const match = {
      ...earlierMatch,
      insights: null,
      art,
      playbackPath: `/match/${earlierMatch.id}/playback/dev-1/1`,
      timelinePath: `/match/${earlierMatch.id}/timeline/dev-1/5`,
    }

    expect(matchDetailSchema.parse(match)).toEqual(match)
  })

  test('art without a bucket has no addresses', () => {
    const art = { state: 'none', manifestUrl: null, baseUrl: null }
    const match = { ...earlierMatch, insights: null, art, playbackPath: null, timelinePath: null }

    expect(matchDetailSchema.safeParse(match).success).toBe(true)
  })

  test('an art state the api never sends is refused', () => {
    const match = {
      ...earlierMatch,
      insights: null,
      art: { ...art, state: 'exporting' },
      playbackPath: null,
      timelinePath: null,
    }

    expect(matchDetailSchema.safeParse(match).success).toBe(false)
  })
})

const summary = {
  id: '6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e6f',
  patch: '11.01',
  mapName: 'Mishima Dojo',
  modeName: 'Stock',
  isRanked: true,
  isCustom: false,
  queue: 'ranked',
  hasTeams: false,
  stocks: 3,
  durationMs: 90192,
  parsedAt: '2026-11-18T21:58:39.205Z',
  mapPictureUrl: null,
  players: [
    {
      slot: 1,
      brawlhallaId: 1001,
      name: 'Alpha',
      team: 0,
      legendId: 3,
      legendName: 'Ember',
      legendKey: 'ember',
      kos: 3,
      deaths: 1,
      damageDealt: 287.4,
      score: null,
      isWinner: true,
    },
    {
      slot: 2,
      brawlhallaId: 1002,
      name: 'Bravo',
      team: 0,
      legendId: 7,
      legendName: 'Kor',
      legendKey: 'kor',
      kos: 1,
      deaths: 3,
      damageDealt: 176,
      score: null,
      isWinner: false,
    },
  ],
}

describe('match summary', () => {
  test('a row of a match list reads with its result and the map picture still to come', () => {
    expect(matchSummarySchema.parse(summary)).toEqual(summary)
  })

  test('a player without a result is refused', () => {
    const { isWinner: _isWinner, ...withoutResult } = summary.players[0]

    expect(matchSummarySchema.safeParse({ ...summary, players: [withoutResult] }).success).toBe(false)
  })
})

describe('the fields a match list gained later', () => {
  const bestString = {
    damage: 55,
    moves: [
      { move: 'Side light', weapon: 'Fists' },
      { move: 'Recovery', weapon: 'Fists' },
    ],
  }

  function listed(strings: Array<typeof bestString | null>, playedAt: string | null) {
    const players = summary.players.map((listedPlayer, index) => ({ ...listedPlayer, bestString: strings[index] }))

    return { ...summary, playedAt, arrivedAt: playedAt, players }
  }

  test('a list from an api that does not send them yet still reads', () => {
    const page = { matches: [summary], nextCursor: null }

    expect(summary).not.toHaveProperty('playedAt')
    expect(summary).not.toHaveProperty('arrivedAt')
    expect(summary.players[0]).not.toHaveProperty('bestString')
    expect(recentMatchesSchema.parse(page)).toEqual(page)
  })

  test('a match reads with them, and with null for what nobody knows', () => {
    const known = listed([bestString, null], '2026-11-18T20:14:00.000Z')
    const unknown = listed([null, null], null)

    expect(matchSummarySchema.parse(known)).toEqual(known)
    expect(matchSummarySchema.parse(unknown)).toEqual(unknown)
  })

  test('a string whose damage is not rounded is refused', () => {
    const match = listed([{ ...bestString, damage: 55.23 }, null], null)

    expect(matchSummarySchema.safeParse(match).success).toBe(false)
  })

  test('the match page reads with and without its times, and is not sent the strings', () => {
    const detail = { ...earlierMatch, insights: null, art, playbackPath: null, timelinePath: null }
    const timed = { ...detail, playedAt: null, arrivedAt: '2026-11-18T20:14:00.000Z' }
    const withString = { ...detail, players: [{ ...player, bestString }] }

    expect(matchDetailSchema.parse(detail)).toEqual(detail)
    expect(matchDetailSchema.parse(timed)).toEqual(timed)
    expect(matchDetailSchema.safeParse(withString).success).toBe(false)
  })
})

describe('asking for a page of matches', () => {
  test('a page is 20 matches of every queue unless asked otherwise', () => {
    expect(matchPageInputSchema.parse({})).toEqual({ limit: 20 })
    expect(playerMatchesInputSchema.parse({ brawlhallaId: '7' })).toEqual({ brawlhallaId: 7, limit: 20 })
  })

  test('the queue and the limit read from a query string', () => {
    const asked = { queue: '2v2', limit: '50', cursor: 'next' }

    expect(matchPageInputSchema.parse(asked)).toEqual({ queue: '2v2', limit: 50, cursor: 'next' })
    expect(playerMatchesInputSchema.parse({ ...asked, brawlhallaId: '7' })).toMatchObject({ queue: '2v2', limit: 50 })
  })

  test.each(['0', '51', '1.5', 'many', ''])('a limit of "%s" is refused', (limit) => {
    expect(matchPageInputSchema.safeParse({ limit }).success).toBe(false)
  })

  test('a queue the lists do not know is refused', () => {
    expect(matchPageInputSchema.safeParse({ queue: '3v3' }).success).toBe(false)
  })
})

describe('older matches', () => {
  const players = summary.players.map((listedPlayer) => ({ ...listedPlayer, brawlhallaId: null }))
  const page = { matches: [{ ...summary, players }], nextCursor: null }

  test('read with players nobody knows the id of, like a player’s matches against bots', () => {
    expect(olderMatchesSchema.parse(page)).toEqual(page)
    expect(playerMatchesSchema.parse(page)).toEqual(page)
  })

  test('are said to be there by a newer api only', () => {
    expect(myReplaysSchema.parse({ replays: [] })).toEqual({ replays: [] })

    expect(myReplaysSchema.parse({ replays: [], hasOlderMatches: true })).toEqual({
      replays: [],
      hasOlderMatches: true,
    })
  })
})

describe('uploading replays', () => {
  const files = [new File(['x'], 'a.replay')]

  test('the times the files were last changed are optional', () => {
    expect(replayUploadInputSchema.parse({ files })).toEqual({ files })
  })

  test('the times read from form data', () => {
    const upload = replayUploadInputSchema.parse({ files, lastModifiedMs: ['1795032000000'] })

    expect(upload.lastModifiedMs).toEqual([1_795_032_000_000])
  })
})

describe('the text a list of matches is searched for', () => {
  const wordsOf = (q: string) => matchListInputSchema.parse({ q }).q

  test('is read as its words, each once', () => {
    expect(wordsOf('  Kelpo  mammoth Kelpo ')).toEqual(['Kelpo', 'mammoth'])
    expect(wordsOf(' ')).toEqual([])
    expect(matchListInputSchema.parse({}).q).toBeUndefined()
  })

  test('is refused when it is too long, has too many words or a character the database can’t take', () => {
    const words = (count: number) => Array.from({ length: count }, (_, index) => `w${index}`).join(' ')
    const isTaken = (q: string) => matchListInputSchema.safeParse({ q }).success

    expect([isTaken('a'.repeat(MAX_SEARCH_LENGTH)), isTaken('a'.repeat(MAX_SEARCH_LENGTH + 1))]).toEqual([true, false])
    expect([isTaken(words(MAX_SEARCH_WORDS)), isTaken(words(MAX_SEARCH_WORDS + 1))]).toEqual([true, false])
    expect(isTaken('a\0b')).toBe(false)
  })
})

describe('my matches', () => {
  test('a visitor with no verified player has an empty record and no matches', () => {
    const empty = {
      player: null,
      record: { games: 0, wins: 0, draws: 0, lastParsedAt: null, legends: [] },
      matches: [],
      nextCursor: null,
    }

    expect(myMatchesSchema.parse(empty)).toEqual(empty)
  })

  test('a record counts each legend played with its wins', () => {
    const mine = {
      player: { brawlhallaId: 1001, name: 'Alpha' },
      record: {
        games: 1,
        wins: 1,
        draws: 0,
        lastParsedAt: summary.parsedAt,
        legends: [{ legendId: 3, legendName: 'Ember', legendKey: 'ember', games: 1, wins: 1, draws: 0 }],
      },
      matches: [summary],
      nextCursor: null,
    }

    expect(myMatchesSchema.parse(mine)).toEqual(mine)
  })
})
