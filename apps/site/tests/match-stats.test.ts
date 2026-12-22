import { describe, expect, test } from 'bun:test'
import { matchPlayersOf } from '../src/components/match/match-players'
import { clipOfString, landedAt } from '../src/components/match/page/clips/clip'
import type { MatchStory } from '../src/components/match/page/match-story'
import { killingHitsOf, readMatchStory } from '../src/components/match/page/match-story'
import { readTeamHits } from '../src/components/match/page/replay/team-hits'
import { costliestHabitOf, habitAnswer } from '../src/components/match/page/stats/costly-habits'
import { punishOf } from '../src/components/match/page/stats/habit-punish'
import { hasTeamDamage, readMatchNumbers } from '../src/components/match/page/stats/match-numbers'
import { readTeamDamage } from '../src/components/match/page/stats/team-damage'
import type { LandedString } from '../src/components/match/page/strings/landed-strings'
import { readStrings } from '../src/components/match/page/strings/landed-strings'
import { readInsights, readTeamKoMatch } from './match-fixtures'

const insights = readInsights('duel-a')
const story = readMatchStory(insights)
const players = matchPlayersOf(insights)

function biggestStringOf(of: MatchStory, slot: number): LandedString | null {
  return readStrings(of, slot).toSorted((left, right) => right.damage - left.damage)[0] ?? null
}

describe('the match in numbers', () => {
  test("holds each player's own number and the most of them", () => {
    const { rows, most } = readMatchNumbers(players, story)
    const numbers = rows.map((row) => row.numbers)
    const dealt = players.map(({ player }) => player.damageDealt)

    expect(numbers.map(({ damage }) => damage)).toEqual(dealt)
    expect(most.damage).toBe(Math.max(...dealt))
    expect(numbers.map(({ kos }) => kos.length)).toEqual(players.map(({ player }) => player.kos))
  })

  test("lays a player's openings out the biggest first, and they add up to the damage", () => {
    for (const { numbers } of readMatchNumbers(players, story).rows) {
      const damages = numbers.openings.map(({ damage }) => damage)

      expect(damages).toEqual(damages.toSorted((left, right) => right - left))
      expect(damages.reduce((sum, damage) => sum + damage, 0)).toBeCloseTo(numbers.damage, 0)
    }
  })

  test('has no team damage in a 1v1', () => {
    const { rows, hasTeamDamage: hasAny } = readMatchNumbers(players, story)

    expect(hasAny).toBe(false)
    expect(rows.every(({ numbers }) => !hasTeamDamage(numbers.team))).toBe(true)
  })

  test('holds what each player did to their teammate, and leaves a KO on a teammate out of the KOs', () => {
    const { insights: read, timeline } = readTeamKoMatch()
    const teamHits = readTeamHits(timeline)
    const own = readMatchStory(read, teamHits)
    const { rows, hasTeamDamage: hasAny } = readMatchNumbers(matchPlayersOf(read), own, teamHits)
    const killer = rows.find(({ numbers }) => numbers.slot === 4)?.numbers

    expect(hasAny).toBe(true)
    expect(killer?.team.moves.filter(({ ko }) => ko !== null)).toHaveLength(1)
    expect(killer?.kos.every(({ isByTeammate }) => !isByTeammate)).toBe(true)

    for (const { matchPlayer, numbers } of rows) {
      expect(numbers.team.damage).toBe(matchPlayer.insight.oddities.friendlyDamage)
    }
  })

  test('keeps the team damage as a number alone without the replay', () => {
    const { insights: read } = readTeamKoMatch()
    const { rows, hasTeamDamage: hasAny } = readMatchNumbers(matchPlayersOf(read), readMatchStory(read))

    expect(hasAny).toBe(true)
    expect(rows.every(({ numbers }) => numbers.team.moves.length === 0)).toBe(true)
  })
})

describe('the strings read from the openings', () => {
  test('counts a string only from its second hit', () => {
    for (const { slot } of players) {
      const best = biggestStringOf(story, slot)
      const own = story.openings.filter((opening) => opening.attacker === slot && opening.hits.length > 1)

      expect(best?.damage ?? 0).toBe(Math.max(0, ...own.map((opening) => opening.damage)))
    }
  })

  test('adds what a string did to a second enemy, and leaves out what came after it', () => {
    const [first] = story.openings

    if (!first) {
      throw new Error('the fixture has no opening')
    }

    const hits = [1, 2].map((damage) => ({ code: 'dsig', weapon: 'Fists', damage, offsetMs: 0, isTrue: false }))
    const opening = { ...first, attacker: 1, target: 2, startMs: 1000, endMs: 3000, damage: 60, hits }

    const openings = [
      opening,
      { ...opening, target: 4, startMs: 2000, damage: 50 },
      { ...opening, target: 4, startMs: 5000, endMs: 6000, damage: 70 },
    ]

    expect(biggestStringOf({ ...story, openings }, 1)).toMatchObject({ openings: openings.slice(0, 2), damage: 110 })
  })

  test('shows every move behind its damage, and one that hit both enemies once', () => {
    const [first] = story.openings

    if (!first) {
      throw new Error('the fixture has no opening')
    }

    const hitOf = (code: string, damage: number, offsetMs: number) => ({
      code,
      weapon: 'Axe',
      damage,
      offsetMs,
      isTrue: false,
    })

    const both = { ...first, attacker: 1, startMs: 1000 }
    const onOne = [hitOf('nlight', 10, 0), hitOf('dlight', 12, 900)]
    const onOther = [hitOf('nlight', 10, 16), hitOf('nsig', 20, 1800)]

    const openings = [
      { ...both, target: 2, endMs: 1900, damage: 22, hits: onOne },
      { ...both, target: 4, endMs: 2800, damage: 30, hits: onOther },
    ]

    const best = biggestStringOf({ ...story, openings }, 1)

    expect(best?.hits.map(({ code, damage }) => `${code} ${damage}`)).toEqual(['nlight 20', 'dlight 12', 'nsig 20'])
    expect(best?.damage).toBe(52)

    if (!best) {
      throw new Error('there is a best string')
    }

    const clip = clipOfString({ ...story, openings, kos: [] }, best)

    if (!clip) {
      throw new Error('a string has a clip')
    }

    expect(clip).toMatchObject({ startMs: 1000, endMs: 2800, slots: [1, 2, 4], damage: 52 })
    expect([landedAt(clip, 1000), landedAt(clip, 1900), landedAt(clip, 2800)]).toEqual([1, 2, 3])
  })
})

describe('the KOs', () => {
  test('each name the hits that took the stock', () => {
    expect(story.kos.length).toBeGreaterThan(0)
    expect(story.kos.every((ko) => killingHitsOf(ko).length > 0)).toBe(true)
  })

  test('name the one move when no opening is credited', () => {
    const [ko] = story.kos

    if (!ko) {
      throw new Error('the fixture has no KO')
    }

    expect(killingHitsOf({ ...ko, opening: null, code: 'sair', weapon: 'Sword' })).toMatchObject([
      { code: 'sair', weapon: 'Sword' },
    ])
  })

  test('keep the opening they came long after the last hit of', () => {
    const { insights: read, timeline } = readTeamKoMatch()
    const own = readMatchStory(read, readTeamHits(timeline))
    const late = own.kos.find((each) => each.timeMs === 110_752)

    expect(late).toMatchObject({ opening: null, lastOpening: { attacker: 2, target: 3 } })
  })
})

describe('team damage', () => {
  test('marks the move that took the teammate out, and no other', () => {
    const { insights: read, timeline } = readTeamKoMatch()
    const teamHits = readTeamHits(timeline)
    const own = readMatchStory(read, teamHits)
    const ko = own.kos.find(({ isByTeammate }) => isByTeammate)
    const damage = readTeamDamage(matchPlayersOf(read), own, teamHits)
    const taken = damage.flatMap(({ moves }) => moves).filter((move) => move.ko !== null)

    expect(taken).toHaveLength(1)
    expect(taken[0]).toMatchObject({ hit: { attacker: 4, target: 3, timeMs: 38_464, code: 'nlight' }, ko })

    for (const { player, damage: dealt, moves } of damage) {
      expect(dealt).toBe(player.insight.oddities.friendlyDamage)
      expect(moves.reduce((sum, { hit }) => sum + hit.damage, 0)).toBeCloseTo(dealt, 0)
    }
  })
})

describe('what to fix', () => {
  test('is the habit that cost the most, with a moment for each time it did, the worst first', () => {
    for (const { player, insight } of players) {
      const costly = costliestHabitOf(insight)
      const costs = costly?.moments.map((moment) => moment.costDamage) ?? []

      expect(costly).not.toBeNull()
      expect(costs).toHaveLength(costly?.punished ?? 0)
      expect(costs).toEqual(costs.toSorted((left, right) => right - left))
      expect(habitAnswer(player.name, costly)).toContain(`${costly?.punished} of ${costly?.count}`)
    }
  })

  test('says so when nothing was punished', () => {
    const [player] = players

    if (!player) {
      throw new Error('the fixture has no player')
    }

    expect(costliestHabitOf({ ...player.insight, habits: [] })).toBeNull()
    expect(habitAnswer('Ann', null)).toBe('Ann never got hit for a habit')
  })

  test('shows each time with the opening the insights name, not another one close by', () => {
    const { insights: read } = readTeamKoMatch()
    const own = readMatchStory(read)
    const picked = matchPlayersOf(read).find(({ slot }) => slot === 4)
    const moments = picked?.insight.habits.flatMap((habit) => habit.moments).filter((moment) => moment.costDamage > 0)

    expect(moments?.length).toBeGreaterThan(0)

    for (const moment of moments ?? []) {
      const { opening } = punishOf(moment, own, 4)

      expect(opening).toMatchObject({ target: 4, damage: moment.costDamage, startStep: moment.costStep ?? -1 })
    }
  })

  test('has no opening for a hit that belongs to none', () => {
    const moment = { timeMs: 2000, option: 'attack', costDamage: 4, costStep: 7 }

    expect(punishOf(moment, story, 1)).toEqual({ opening: null, hitMs: 2000 })
  })
})
