import { describe, expect, test } from 'bun:test'
import type {
  FoundPlayer,
  LadderHistory,
  LadderOptions,
  OneVsOneStanding,
  Player,
  PlayersAnswer,
  PlaySession,
  RankedMode,
  RankedStanding,
  RatingPoint,
  ReplayData,
  ReplayEvent,
  ReplayEventOf,
  ReplayEventType,
  ReplayMatchResult,
  ReplayPlayerStats,
  ReplayWeaponStats,
  TeamStanding,
} from '../src'

type IsSame<Left, Right> = [Left] extends [Right] ? ([Right] extends [Left] ? true : false) : false

// checked by the typecheck, not at run time: these lines only compile while the types hold
const dataEventsAreEvents: IsSame<NonNullable<ReplayData['timeline']>['events'][number], ReplayEvent> = true
const killerMayBeNoOne: IsSame<ReplayEventOf<'ko'>['killer'], number | null> = true
const koIsAType: 'ko' extends ReplayEventType ? true : false = true
const manyPlayersArePlayers: IsSame<PlayersAnswer['players'][number], Player> = true
const foundPlayerIsAPlayer: FoundPlayer extends Player ? true : false = true
const matchedNameMayBeNull: IsSame<FoundPlayer['matchedName'], string | null> = true
const modesAreKnown: IsSame<RankedMode, '1v1' | '2v2' | 'solo2v2'> = true
const beforeIsAPoint: IsSame<LadderHistory['before'], RatingPoint | null> = true

const ladderTakesAStandingsRegion: OneVsOneStanding['region'] extends NonNullable<LadderOptions['region']>
  ? true
  : false = true

const sessionsMayBeNull: IsSame<LadderHistory['sessions'], PlaySession[] | null> = true

describe('named types', () => {
  test('a ladder is asked for with the region of a standing', () => {
    expect(ladderTakesAStandingsRegion).toBe(true)
  })

  test('the events in the data are the events of the timeline', () => {
    expect([dataEventsAreEvents, killerMayBeNoOne, koIsAType]).toEqual([true, true, true])
  })

  test('a KO narrows to its own fields', () => {
    const ko: ReplayEventOf<'ko'> = { step: 1, type: 'ko', player: 2, killer: null, damage: 120, teamKo: false }
    const event: ReplayEvent = ko

    expect(event.type === 'ko' ? event.damage : 0).toBe(120)
  })

  test('a weapon row and a result read as the stats page needs them', () => {
    const row: ReplayWeaponStats = {
      weapon: 'Fists',
      displayName: 'Gauntlets',
      timeHeldMs: 1000,
      damageDealt: 40,
      damageTaken: 12,
      kos: 1,
    }

    const result: ReplayMatchResult = { winningSide: 2, winningSlots: [3, 4], endedBy: 'stocks' }
    const rows: ReplayPlayerStats['weaponStats'] = [row]

    expect(rows[0]?.displayName).toBe('Gauntlets')
    expect(result.winningSlots).toEqual([3, 4])
  })

  test('players and their history are made of the named parts', () => {
    expect([
      manyPlayersArePlayers,
      foundPlayerIsAPlayer,
      matchedNameMayBeNull,
      modesAreKnown,
      beforeIsAPoint,
      sessionsMayBeNull,
    ]).not.toContain(false)
  })

  test('a 1v1 and a team standing are both a ranked standing', () => {
    const solo: RankedStanding = {
      season: 43,
      region: 'US-E',
      rating: 1827,
      peakRating: 1827,
      tier: 'Platinum 3',
      wins: 16,
      games: 24,
      seenAt: '2026-12-18T01:33:20.754Z',
    }

    const oneVsOne: OneVsOneStanding = { ...solo, rank: { region: 5, global: null } }
    const team: TeamStanding = { ...solo, partner: { brawlhallaId: 2752696, name: 'Glue' } }
    const standings: RankedStanding[] = [solo, oneVsOne, team]

    expect(standings.map(({ rating }) => rating)).toEqual([1827, 1827, 1827])
  })
})
