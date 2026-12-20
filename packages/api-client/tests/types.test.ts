import { describe, expect, test } from 'bun:test'
import type {
  ReplayData,
  ReplayEvent,
  ReplayEventOf,
  ReplayEventType,
  ReplayMatchResult,
  ReplayPlayerStats,
  ReplayWeaponStats,
} from '../src'

type IsSame<Left, Right> = [Left] extends [Right] ? ([Right] extends [Left] ? true : false) : false

// checked by the typecheck, not at run time: these lines only compile while the types hold
const dataEventsAreEvents: IsSame<NonNullable<ReplayData['timeline']>['events'][number], ReplayEvent> = true
const killerMayBeNoOne: IsSame<ReplayEventOf<'ko'>['killer'], number | null> = true
const koIsAType: 'ko' extends ReplayEventType ? true : false = true

describe('named types', () => {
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
})
