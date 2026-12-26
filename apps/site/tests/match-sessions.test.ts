import { describe, expect, test } from 'bun:test'
import { agoMarksOf } from '../src/components/matches/list/ago-marks'
import { lineOf } from '../src/components/matches/list/line-of'
import { hoursText, sessionHoursOf } from '../src/components/matches/list/session-hours'
import { sessionLabel } from '../src/components/matches/list/session-label'
import { recordOf, sessionsOf } from '../src/components/matches/list/sessions'
import { sittingsOf } from '../src/components/matches/list/sittings'
import type { ListMatch } from '../src/components/matches/matches-model'
import { matchPlayer, matchSummary } from './match-summary'

type Player = ListMatch['players'][number]

const minute = 60_000
const you = 7

function playerOf(slot: number, team: number, isWinner: boolean, extra: Partial<Player> = {}): Player {
  return matchPlayer(slot, { slot, team, isWinner, damageDealt: 100 * slot, ...extra })
}

function matchOf(id: string, parsedAt: string, players: Player[], extra: Partial<ListMatch> = {}): ListMatch {
  return matchSummary(id, players, { durationMs: 180_000, parsedAt, ...extra })
}

function afterNoon(minutesIn: number): string {
  return new Date(Date.UTC(2026, 11, 22, 12, 0) + minutesIn * minute).toISOString()
}

function ownMatch(id: string, minutesIn: number, isWon: boolean, extra: Partial<ListMatch> = {}): ListMatch {
  const players = [playerOf(1, 1, isWon, { brawlhallaId: you }), playerOf(2, 2, !isWon)]

  return matchOf(id, afterNoon(minutesIn), players, extra)
}

const idsOf = (groups: Array<{ matches: ListMatch[] }>) =>
  groups.map(({ matches }) => matches.map((match) => match.id).join(' '))

describe('sessions', () => {
  test('a break of more than 45 minutes starts another session', () => {
    const minutesIn = { d: 120, c: 115, b: 50, a: 5 }
    const matches = Object.entries(minutesIn).map(([id, minutes]) => ownMatch(id, minutes, true))

    expect(idsOf(sessionsOf(matches))).toEqual(['d c', 'b a'])
  })

  test('matches a break apart from the first but not from each other stay together', () => {
    const matches = [ownMatch('c', 80, true), ownMatch('b', 40, true), ownMatch('a', 0, true)]

    expect(sessionsOf(matches)).toHaveLength(1)
  })

  test('replays uploaded together are split by when they were played', () => {
    const matches = [
      ownMatch('c', 600, true, { playedAt: afterNoon(500) }),
      ownMatch('b', 600, true, { playedAt: afterNoon(490) }),
      ownMatch('a', 600, true, { playedAt: afterNoon(-2000) }),
    ]

    expect(idsOf(sessionsOf(matches))).toEqual(['c b', 'a'])
  })

  test('matches another site sent are split by when they came in', () => {
    const matches = [
      ownMatch('c', 600, true, { playedAt: null, arrivedAt: afterNoon(599) }),
      ownMatch('b', 590, true, { playedAt: null, arrivedAt: afterNoon(589) }),
      ownMatch('a', 200, true, { playedAt: null, arrivedAt: afterNoon(199) }),
    ]

    expect(idsOf(sessionsOf(matches))).toEqual(['c b', 'a'])
  })

  test('the record counts wins and losses, and leaves out a match nobody won', () => {
    const drawn = matchOf('a', afterNoon(0), [playerOf(1, 1, false, { brawlhallaId: you }), playerOf(2, 2, false)])
    const matches = [ownMatch('d', 10, true), ownMatch('c', 5, false), ownMatch('b', 1, true), drawn]

    expect(recordOf(matches, you)).toEqual({ wins: 2, losses: 1, unranked: 0 })
  })

  test('the record says how many unranked matches it leaves out', () => {
    const unranked = ownMatch('a', 0, true, { queue: 'unranked', isRanked: false })
    const matches = [ownMatch('c', 10, false), ownMatch('b', 5, true), unranked]

    expect(recordOf(matches, you)).toEqual({ wins: 1, losses: 1, unranked: 1 })
  })

  test('there is no record over fewer than two matches that count', () => {
    const unranked = ownMatch('a', 0, true, { queue: 'unranked', isRanked: false })

    expect(recordOf([ownMatch('b', 5, false), unranked], you)).toBeNull()
    expect(recordOf([unranked, unranked], you)).toBeNull()
  })
})

describe('session names', () => {
  // the visitor is at UTC, so their clock reads what the dates say
  const now = new Date('2026-12-22T22:30:00.000Z')
  const nameOf = (startedAt: string, offsetMinutes = 0) => sessionLabel(new Date(startedAt), now, () => offsetMinutes)

  test('this evening is tonight, this afternoon is today', () => {
    expect(nameOf('2026-12-22T21:00:00.000Z')).toBe('Tonight')
    expect(nameOf('2026-12-22T14:00:00.000Z')).toBe('Today')
  })

  test('the day before is last night or yesterday', () => {
    expect(nameOf('2026-12-21T23:00:00.000Z')).toBe('Last night')
    expect(nameOf('2026-12-21T11:00:00.000Z')).toBe('Yesterday')
  })

  test('after midnight it is still last night, and later the day the clock said', () => {
    expect(nameOf('2026-12-22T02:00:00.000Z')).toBe('Last night')
    expect(nameOf('2026-12-20T01:30:00.000Z')).toBe('Sunday')
    expect(nameOf('2026-12-12T01:30:00.000Z')).toBe('12 Dec')
    // half past one for a visitor five hours behind
    expect(nameOf('2026-12-12T06:30:00.000Z', 300)).toBe('12 Dec')
  })

  test('all that is older than last night is counted by the calendar, so a day has one name', () => {
    expect(nameOf('2026-12-21T01:30:00.000Z')).toBe('Yesterday')
    expect(nameOf('2026-12-21T14:00:00.000Z')).toBe('Yesterday')
    expect(nameOf('2026-12-16T01:30:00.000Z')).toBe('Wednesday')
    expect(nameOf('2026-12-16T14:00:00.000Z')).toBe('Wednesday')
  })

  test('before a clock change it is the day of the clock back then', () => {
    // amsterdam is an hour further ahead of UTC in summer
    const amsterdamOffsetAt = (at: Date) => (at < new Date('2026-10-25T01:00:00.000Z') ? -120 : -60)

    expect(sessionLabel(new Date('2026-10-20T22:20:00.000Z'), now, amsterdamOffsetAt)).toBe('21 Oct')
  })

  test('within a week it is the weekday, then the date', () => {
    expect(nameOf('2026-12-19T15:00:00.000Z')).toBe('Saturday')
    expect(nameOf('2026-12-12T15:00:00.000Z')).toBe('12 Dec')
  })

  test('the name follows the visitor’s clock, not the server’s', () => {
    // 21:00 UTC is 16:00 for a visitor five hours behind
    expect(nameOf('2026-12-22T21:00:00.000Z', 300)).toBe('Today')
  })
})

describe('the hours of a session', () => {
  // every sample match took three minutes
  const hoursOf = (matches: ListMatch[], isTwelveHour = false, timeZone = 'UTC') => {
    const hours = sessionHoursOf(matches)

    return hours && hoursText(hours, { isTwelveHour, timeZone })
  }

  const evening = [ownMatch('b', 600, true), ownMatch('a', 543, true)]

  test('run from the start of its first match to the end of its last', () => {
    expect(hoursOf(evening)).toBe('21:00 – 22:00')
  })

  test('are written as the visitor’s clock does, where they are', () => {
    expect(hoursOf(evening, true)).toBe('9:00 PM – 10:00 PM')
    expect(hoursOf(evening, false, 'America/New_York')).toBe('16:00 – 17:00')
  })

  test('name no day on a night past midnight', () => {
    expect(hoursOf([ownMatch('b', 730, true), ownMatch('a', 693, true)])).toBe('23:30 – 00:10')
  })

  test('are the start alone for a single match', () => {
    expect(hoursOf([ownMatch('a', 543, true)])).toBe('21:00')
  })

  test('are the start alone when only one has a time', () => {
    expect(hoursOf([ownMatch('b', 600, true, { playedAt: null }), ownMatch('a', 543, true)])).toBe('21:00')
  })

  test('hold for a list out of order', () => {
    expect(hoursOf(evening.toReversed())).toBe('21:00 – 22:00')
  })

  test('leave out a match nobody knows the time of, and are missing when that is all of them', () => {
    const unknown = ownMatch('c', 660, true, { playedAt: null })

    expect(hoursOf([unknown, ...evening, unknown])).toBe('21:00 – 22:00')
    expect(hoursOf([unknown])).toBeNull()
  })
})

describe('a match’s line', () => {
  test('the visitor’s side leads, with what each side dealt', () => {
    const own = playerOf(1, 1, true, { brawlhallaId: you, damageDealt: 412.6 })
    const line = lineOf(matchOf('a', afterNoon(0), [playerOf(2, 2, false), own]), you)

    expect(line.result).toEqual({ kind: 'won' })
    expect(line.followed).toBe(own)
    expect([line.leadDamage, line.otherDamage]).toEqual([413, 200])
  })

  test('in a free for all the visitor stands alone against the others, who are no side', () => {
    const own = playerOf(1, 0, false, { brawlhallaId: you })
    const line = lineOf(matchOf('f', afterNoon(0), [playerOf(2, 0, true), own, playerOf(3, 0, false)]), you)

    expect(line.lead).toEqual([own])
    expect(line.others.map((player) => player.slot)).toEqual([2, 3])
    expect(line.otherDamage).toBeNull()
  })
})

describe('a line of a crowded match', () => {
  test('with three teams, the visitor’s teammate stands with them and not among the others', () => {
    const players = [
      playerOf(1, 1, false, { brawlhallaId: you }),
      playerOf(2, 2, true),
      playerOf(3, 3, false),
      playerOf(4, 1, false),
      playerOf(5, 2, true),
      playerOf(6, 3, false),
    ]

    const line = lineOf(matchOf('t', afterNoon(0), players, { hasTeams: true }), you)

    expect(line.lead.map((player) => player.slot)).toEqual([1, 4])
    expect(line.others.map((player) => player.slot)).toEqual([2, 5, 3, 6])
    expect(line.leadDamage).toBe(500)
  })

  test('a player in it twice under one id is told by one entry, portrait and result alike', () => {
    const lost = playerOf(1, 0, false, { brawlhallaId: you })
    const won = playerOf(2, 0, true, { brawlhallaId: you })
    const line = lineOf(matchOf('d', afterNoon(0), [lost, won, playerOf(3, 0, false)]), you)

    expect(line.followed).toBe(lost)
    expect(line.lead).toEqual([lost])
    expect(line.result).toEqual({ kind: 'lost' })
  })
})

describe('sittings in everyone’s matches', () => {
  const versus = (id: string, minutesIn: number, firstId: number, secondId: number) =>
    matchOf(id, afterNoon(minutesIn), [
      playerOf(1, 1, true, { brawlhallaId: firstId }),
      playerOf(2, 2, false, { brawlhallaId: secondId }),
    ])

  test('matches with a player in common are one sitting, also when others uploaded in between', () => {
    const matches = [versus('d', 30, 10, 21), versus('c', 20, 50, 60), versus('b', 15, 22, 10), versus('a', 5, 10, 23)]
    const sittings = sittingsOf(matches, false)

    expect(idsOf(sittings)).toEqual(['d b a', 'c'])
    expect(sittings[0]?.players.map((player) => player.brawlhallaId)).toEqual([10])
  })

  test('a sitting shows the legend its player was on most, in the skin they wore last on it', () => {
    const on = (id: string, minutesIn: number, legendKey: string, skinId: number | null = null) =>
      matchOf(id, afterNoon(minutesIn), [
        playerOf(1, 1, true, { brawlhallaId: 10, legendKey, skinId }),
        playerOf(2, 2, false, { brawlhallaId: minutesIn }),
      ])

    const shown = (matches: ListMatch[]) => {
      const mostPlayed = sittingsOf(matches, false)[0]?.players[0]?.mostPlayed

      return [mostPlayed?.legendKey, mostPlayed?.skinId]
    }

    expect(shown([on('c', 30, 'nix', 9), on('b', 20, 'kor', 351), on('a', 10, 'kor', 352)])).toEqual(['kor', 351])
    // the latest of two played as often
    expect(shown([on('b', 20, 'nix'), on('a', 10, 'kor')])).toEqual(['nix', null])
  })

  test('a bot in two matches doesn’t make them one sitting', () => {
    const againstBot = (id: string, minutesIn: number, brawlhallaId: number) =>
      matchOf(id, afterNoon(minutesIn), [
        playerOf(1, 1, true, { brawlhallaId: null }),
        playerOf(2, 2, false, { brawlhallaId }),
      ])

    const sittings = sittingsOf([againstBot('b', 20, 10), againstBot('a', 10, 20)], false)

    expect(idsOf(sittings)).toEqual(['b', 'a'])
    expect(sittings[0]?.players.map((player) => player.brawlhallaId)).toEqual([10])
  })

  test('a long break ends a sitting', () => {
    expect(idsOf(sittingsOf([versus('b', 200, 10, 21), versus('a', 5, 10, 22)], false))).toEqual(['b', 'a'])
  })

  test('a sitting an older match may still join isn’t whole while the list goes on', () => {
    const matches = [versus('c', 200, 10, 21), versus('b', 20, 50, 60), versus('a', 5, 30, 40)]
    const wholeOnes = (isCut: boolean) => sittingsOf(matches, isCut).map((sitting) => sitting.isWhole)

    expect(wholeOnes(true)).toEqual([true, false, false])
    expect(wholeOnes(false)).toEqual([true, true, true])
  })
})

describe('matches nobody knows the time of', () => {
  const unknown = (id: string, patch: string, minutesIn = 600) =>
    ownMatch(id, minutesIn, true, { patch, playedAt: null })

  const known = (id: string, playedAt: string, patch = '11.02') => ownMatch(id, 600, true, { patch, playedAt })

  test('are one session for each patch, whenever they were uploaded', () => {
    const matches = [
      known('e', '2026-12-22T21:00:00.000Z'),
      unknown('d', '10.09', 600),
      unknown('c', '10.09', 0),
      unknown('b', '8.03'),
      known('a', '2023-12-24T15:00:00.000Z', '8.03'),
    ]

    const sessions = sessionsOf(matches)

    expect(idsOf(sessions)).toEqual(['e', 'd c', 'b', 'a'])
  })

  test('stay in the evening they were read in, on its patch', () => {
    const matches = [
      known('d', '2026-12-10T10:20:00.000Z'),
      unknown('c', '11.02', 610),
      known('b', '2026-12-10T10:00:00.000Z'),
      known('a', '2026-12-10T07:00:00.000Z'),
    ]

    const readAt = '2026-12-10T10:10:00.000Z'
    const read = matches.map((match) => ({ ...match, parsedAt: readAt }))
    const sessions = sessionsOf(read)

    expect(idsOf(sessions)).toEqual(['d c b', 'a'])
    expect(idsOf(sittingsOf(read, false))).toEqual(['d c b', 'a'])
  })

  test('don’t tie the evenings on either side of them together', () => {
    const matches = [
      known('f', '2026-12-22T21:30:00.000Z'),
      unknown('e', '11.02', 540),
      unknown('d', '11.02', 539),
      unknown('c', '11.02', -3840),
      known('b', '2026-12-19T19:40:00.000Z'),
      unknown('a', '11.02', -3885),
    ]

    expect(idsOf(sessionsOf(matches))).toEqual(['f e d', 'c b a'])
    expect(idsOf(sessionsOf(matches.slice(1)))).toEqual(['e d', 'c b a'])
  })

  test('of an old patch at the end of a page leave their sittings open, in whatever order they came', () => {
    const matches = [unknown('c', '8.03', 600), unknown('b', '8.03', 100), unknown('a', '8.03', 300)]

    expect(sittingsOf(matches, true).map((sitting) => sitting.isWhole)).toEqual([false, false, false])
  })

  test('join a sitting with others of their patch that came in with them, and none played long before', () => {
    const matches = [
      known('e', '2026-12-22T23:30:00.000Z'),
      unknown('d', '11.02', 600),
      unknown('c', '11.02', 590),
      unknown('b', '11.02', 400),
      unknown('a', '10.09', 400),
    ]

    expect(idsOf(sittingsOf(matches, false))).toEqual(['e', 'd c', 'b', 'a'])
  })

  test('at the end of a page leave open whether a sitting with a time goes on', () => {
    const isWhole = (matches: ListMatch[]) => sittingsOf(matches, true)[0]?.isWhole

    expect(isWhole([known('b', '2026-12-22T21:55:00.000Z'), unknown('a', '11.02')])).toBe(false)
    expect(isWhole([known('b', '2026-12-22T21:55:00.000Z'), known('a', '2026-12-20T21:00:00.000Z')])).toBe(true)
    expect(isWhole([known('b', '2026-12-22T21:55:00.000Z'), unknown('a', '8.03')])).toBe(true)
  })
})

describe('how long ago each line was', () => {
  const now = new Date(afterNoon(0))
  const playedAgo = (...minutes: number[]) => minutes.map((minutesAgo) => ownMatch('m', -minutesAgo, true))

  test('every line tells its own time while they differ', () => {
    expect(agoMarksOf(playedAgo(2, 7, 11), now)).toEqual([
      { text: '2m', isRepeated: false },
      { text: '7m', isRepeated: false },
      { text: '11m', isRepeated: false },
    ])
  })

  test('a time that repeats is known on every line, and new on its first', () => {
    const marks = agoMarksOf(playedAgo(58, 61, 75, 119, 121), now)

    expect(marks.map((mark) => mark.text)).toEqual(['58m', '1h', '1h', '1h', '2h'])
    expect(marks.map((mark) => mark.isRepeated)).toEqual([false, false, true, true, false])
  })

  test('it goes by the upload, then by the arrival from another site, and by neither with an api that says neither', () => {
    const matches = [
      ownMatch('c', -5, true),
      ownMatch('b', -5, true, { playedAt: null, arrivedAt: afterNoon(-6) }),
      ownMatch('a', -5, true, { playedAt: afterNoon(-8), arrivedAt: null }),
    ]

    expect(agoMarksOf(matches, now).map((mark) => mark.text)).toEqual(['5m', '6m', '8m'])
  })

  test('it is the patch when nobody knows', () => {
    const unknown = (id: string) => ownMatch(id, -5, true, { playedAt: null, arrivedAt: null })

    expect(agoMarksOf([ownMatch('c', -5, true), unknown('b'), unknown('a')], now)).toEqual([
      { text: '5m', isRepeated: false },
      { text: 'Patch 11.02', isRepeated: false },
      { text: 'Patch 11.02', isRepeated: true },
    ])
  })
})
