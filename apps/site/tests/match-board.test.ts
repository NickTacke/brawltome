import { describe, expect, test } from 'bun:test'
import { matchPlayersOf } from '../src/components/match/match-players'
import { readMatchStory } from '../src/components/match/page/match-story'
import type { Board, BoardPlayer } from '../src/components/match/page/overview/board'
import { readBoard, stockKinds } from '../src/components/match/page/overview/board'
import { clipsOfEach } from '../src/components/match/page/overview/clips-of-each'
import type { FilmCell } from '../src/components/match/page/overview/film-cell'
import { clipsOf, mostCells } from '../src/components/match/page/overview/film-cell'
import type { PlayerFilms } from '../src/components/match/page/overview/films'
import { cellsOf, isCellLit, readFilms } from '../src/components/match/page/overview/films'
import { momentsWonBy } from '../src/components/match/page/player/own-moments'
import { readUsedWeapons } from '../src/components/match/page/player/used-moves'
import { readTeamHits } from '../src/components/match/page/replay/team-hits'
import type { InsightsFixture } from './match-fixtures'
import { readInsights, readTeamKoMatch } from './match-fixtures'

const fixtures: InsightsFixture[] = ['duel-a', 'duel-b', 'doubles-a', 'doubles-b']

function matchOf(name: InsightsFixture) {
  const insights = readInsights(name)
  const story = readMatchStory(insights)
  const board = readBoard(matchPlayersOf(insights), story)

  return { story, board, films: readFilms(board, story) }
}

function teamMatch(hasReplay: boolean) {
  const { insights, timeline } = readTeamKoMatch()
  const teamHits = hasReplay ? readTeamHits(timeline) : []
  const story = readMatchStory(insights, teamHits)
  const board = readBoard(matchPlayersOf(insights), story, teamHits)

  return { story, board, films: readFilms(board, story) }
}

const ascending = (left: number, right: number) => left - right

const everyone = (board: Board): BoardPlayer[] => board.sides.flatMap(({ players }) => players)

function playerAt(board: Board, slot: number): BoardPlayer {
  const player = everyone(board).find(({ matchPlayer }) => matchPlayer.slot === slot)

  if (!player) {
    throw new Error(`the match has no player in slot ${slot}`)
  }

  return player
}

const listsOf = ({ stocks, damage, stats }: PlayerFilms): FilmCell[][] => [stocks, ...damage, ...Object.values(stats)]

describe('the scoreboard', () => {
  test('has everybody once, the winners first', () => {
    for (const name of fixtures) {
      const { board, story } = matchOf(name)
      const slots = everyone(board).map(({ matchPlayer }) => matchPlayer.slot)

      expect(slots.toSorted(ascending)).toEqual(story.players.map(({ slot }) => slot).toSorted(ascending))
      expect(board.sides[0]?.players.every(({ isWinner }) => isWinner)).toBe(true)
      expect(board.sides[1]?.players.some(({ isWinner }) => isWinner)).toBe(false)
    }
  })

  test('splits all of the damage into pieces, the biggest weapon first', () => {
    for (const name of fixtures) {
      for (const { pieces, damage } of everyone(matchOf(name).board)) {
        const total = pieces.reduce((sum, piece) => sum + piece.damage, 0)
        const named = pieces.flatMap((piece) => (piece.weapon === null ? [] : piece.damage))

        expect(Math.abs(total - damage)).toBeLessThan(1)
        expect(named).toEqual(named.toSorted((left, right) => right - left))
      }
    }
  })

  test('gives every stock that went to one player', () => {
    for (const name of fixtures) {
      const { board, story } = matchOf(name)

      expect(everyone(board).flatMap(({ stocks }) => stocks)).toHaveLength(story.kos.length)
    }
  })

  test("a teammate's stock is none of the enemies'", () => {
    const { stocks } = playerAt(teamMatch(true).board, 4)
    const kinds = stocks.map(({ kind }) => stockKinds.indexOf(kind))

    expect(stocks.filter(({ kind }) => kind === 'teammate').map(({ victim }) => victim.slot)).toEqual([3])
    expect(stocks.filter(({ kind }) => kind === 'enemy').some(({ victim }) => victim.slot === 3)).toBe(false)
    expect(kinds).toEqual(kinds.toSorted(ascending))
  })

  test('has the team damage without the replay, and its moves with it', () => {
    const before = teamMatch(false)
    const after = teamMatch(true)
    const { damage } = playerAt(before.board, 4).team

    expect(damage).toBeGreaterThan(0)
    expect(playerAt(after.board, 4).team.damage).toBe(damage)
    expect(before.films.get(4)?.stats.team).toEqual([])
    expect(after.films.get(4)?.stats.team.length).toBeGreaterThan(0)
  })
})

describe('what a part of the scoreboard shows', () => {
  test('stays short, with a key for every fact', () => {
    for (const name of fixtures) {
      for (const films of matchOf(name).films.values()) {
        for (const cells of [...films.damage, ...Object.values(films.stats)]) {
          expect(cells.length).toBeLessThanOrEqual(mostCells)
        }

        for (const cells of listsOf(films)) {
          expect(new Set(cells.map(({ key }) => key)).size).toBe(cells.length)
        }
      }
    }
  })

  test('has a clip for every stock, with the damage it went at', () => {
    const { board, films } = matchOf('duel-a')

    for (const { stocks, matchPlayer } of everyone(board)) {
      const cells = films.get(matchPlayer.slot)?.stocks ?? []

      expect(cells.map(({ detail }) => detail?.figure)).toEqual(stocks.map(({ ko }) => String(Math.round(ko.damage))))
      expect(cells.every(({ clip }) => clip !== null)).toBe(true)
    }
  })

  test('adds a weapon up to its piece of the damage', () => {
    for (const { matchPlayer, pieces } of everyone(matchOf('duel-a').board)) {
      const damage = matchOf('duel-a').films.get(matchPlayer.slot)?.damage ?? []

      for (const [index, piece] of pieces.entries()) {
        const cells = damage[index] ?? []
        const total = cells.reduce((sum, { detail }) => sum + Number(detail?.figure), 0)

        // every figure is rounded on its own
        expect(Math.abs(total - piece.damage)).toBeLessThanOrEqual(mostCells / 2 + 1)
      }
    }
  })

  test('shows every move of a weapon in a moment of its own', () => {
    const { story, board, films } = matchOf('duel-a')

    for (const { matchPlayer, pieces } of everyone(board)) {
      const used = readUsedWeapons(story, matchPlayer.player)

      for (const [index, { weapon }] of pieces.entries()) {
        // what is left over is told by weapon, not by move
        if (weapon === null) {
          continue
        }

        const cells = (films.get(matchPlayer.slot)?.damage[index] ?? []).filter(({ clip }) => clip !== null)
        const moves = used.find((entry) => entry.weapon === weapon)?.moves ?? []
        const most = new Set(moves.slice(0, cells.length).flatMap(({ moments }) => moments)).size

        expect(clipsOf(cells)).toHaveLength(Math.min(cells.length, most))
      }
    }
  })

  test('gives every move its best moment that is free, and shares one only when it has to', () => {
    const { story } = matchOf('duel-a')
    const [ko, second, third] = momentsWonBy(story, 1)

    if (!ko || !second || !third) {
      throw new Error('the fixture has too few openings')
    }

    const keysOf = (...choices: Array<Array<typeof ko>>) => clipsOfEach(story, choices).map((clip) => clip?.key)
    const [a, b, c] = [ko, second, third].map(({ key }) => `moment-${key}`)

    // the first keeps the stock it took while the next has another to show
    expect(keysOf([ko, second], [ko, third])).toEqual([a, c])
    // and leaves it to one that has nothing else
    expect(keysOf([ko, second], [ko])).toEqual([b, a])
    expect(keysOf([ko, second], [third, second], [ko, third])).toEqual([b, c, a])
    expect(keysOf([ko], [ko], [])).toEqual([a, a, undefined])

    const [once, again] = clipsOfEach(story, [[ko], [ko]])

    expect(again).toBe(once ?? null)
  })

  test('plays the hits of one string as one clip', () => {
    for (const { stats } of matchOf('duel-a').films.values()) {
      expect(stats.string.length).toBeGreaterThan(0)
      expect(clipsOf(stats.string)).toHaveLength(1)
    }
  })

  test('sums up the hits of a long string that do not fit', () => {
    const { story, board } = matchOf('duel-a')
    const [side] = board.sides
    const [player] = side?.players ?? []
    const hit = player?.best?.hits[0]

    if (!side || !player?.best || !hit) {
      throw new Error('the fixture has no string')
    }

    const hits = Array.from({ length: mostCells + 2 }, (_, index) => ({ ...hit, damage: 10, offsetMs: index * 100 }))
    const long = { ...player, best: { ...player.best, hits } }
    const films = readFilms({ ...board, sides: [{ ...side, players: [long] }] }, story)
    const cells = films.get(player.matchPlayer.slot)?.stats.string ?? []

    expect(cells).toHaveLength(mostCells)
    expect(cells.at(-1)).toMatchObject({ title: '+3', detail: { figure: '30' } })
  })

  test('has a key of its own for a move that hit two teammates at once', () => {
    const { board, story } = teamMatch(true)
    const player = playerAt(board, 4)
    const [move] = player.team.moves

    if (!move) {
      throw new Error('the fixture has no team hit')
    }

    const moves = [move, { ...move, hit: { ...move.hit, target: 1 } }]
    const both = { ...player, team: { ...player.team, moves } }
    const films = readFilms({ ...board, sides: board.sides.map((side) => ({ ...side, players: [both] })) }, story)
    const keys = films.get(4)?.stats.team.map(({ key }) => key) ?? []

    expect(keys).toHaveLength(2)
    expect(new Set(keys).size).toBe(2)
  })

  test('lights every cell whose moment is on, and in a string the hit that landed last', () => {
    const { films } = matchOf('duel-a')
    const [first, other] = films.get(1)?.damage[0]?.filter(({ clip }) => clip !== null) ?? []

    if (!first || !other) {
      throw new Error('the fixture has too few moves')
    }

    const cells = [first, other, { ...other, clip: first.clip }]

    const litOf = (topic: 'damage' | 'string', landed: number) =>
      [...cells.keys()].filter((index) => isCellLit(topic, cells, index, { clip: first.clip, landed }))

    expect(litOf('damage', 0)).toEqual([0, 2])
    expect(litOf('string', 0)).toEqual([])
    expect(litOf('string', 2)).toEqual([1])
    expect(litOf('string', 9)).toEqual([2])
  })

  test('is nothing for a player or a piece that is not there', () => {
    const films = matchOf('duel-a').films.get(1)

    expect(cellsOf(undefined, { topic: 'stocks', at: 0 })).toEqual([])
    expect(cellsOf(films, { topic: 'damage', at: 99 })).toEqual([])
  })
})
