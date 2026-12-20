import { describe, expect, test } from 'bun:test'
import type { ReplayData, ReplayEvent, ReplayEventType, ReplayPlayer, ReplayPlayerStats, ReplayTimeline } from '../src'

type IsSame<Left, Right> = [Left] extends [Right] ? ([Right] extends [Left] ? true : false) : false

// these only compile when each named type is the part of the response it names
const isPlayer: IsSame<ReplayPlayer, ReplayData['match']['players'][number]> = true
const isStats: IsSame<ReplayPlayerStats, ReplayData['stats'][number]> = true
const isEvent: IsSame<ReplayEvent, ReplayTimeline['events'][number]> = true

describe('named types', () => {
  test('name the parts of the responses', () => {
    expect([isPlayer, isStats, isEvent]).toEqual([true, true, true])
  })

  test('an event narrows by its type', () => {
    const type: ReplayEventType = 'ko'
    const event = { step: 1, type, player: 1, killer: null, damage: 120 } as ReplayEvent

    expect(event.type === 'ko' ? event.damage : 0).toBe(120)
  })
})
