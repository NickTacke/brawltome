import { describe, expect, test } from 'bun:test'
import type { Timeline } from '../src/index.ts'
import { slotsBackToFront } from '../src/index.ts'

const timelineOf = (weapons: Record<string, Array<[number, string]>>): Pick<Timeline, 'state'> => ({
  state: Object.fromEntries(Object.entries(weapons).map(([slot, weapon]) => [slot, { weapon, animation: [] }])),
})

describe('slotsBackToFront', () => {
  const timeline = timelineOf({
    1: [
      [0, 'Unarmed'],
      [200, 'Bow'],
      [300, 'Unarmed'],
    ],
    2: [
      [0, 'Unarmed'],
      [100, 'Axe'],
      [250, 'Unarmed'],
    ],
    3: [[0, 'Unarmed']],
  })

  test('has the players in their own order until one picks up a weapon', () => {
    expect(slotsBackToFront(timeline, 99)).toEqual([1, 2, 3])
  })

  test('puts whoever picks up a weapon over the others', () => {
    expect(slotsBackToFront(timeline, 100)).toEqual([1, 3, 2])
    expect(slotsBackToFront(timeline, 200)).toEqual([3, 2, 1])
  })

  test('puts whoever loses a weapon over the others too', () => {
    expect(slotsBackToFront(timeline, 250)).toEqual([3, 1, 2])
    expect(slotsBackToFront(timeline, 300)).toEqual([3, 2, 1])
  })

  test('goes back to the order of an earlier step', () => {
    slotsBackToFront(timeline, 300)

    expect(slotsBackToFront(timeline, 100.5)).toEqual([1, 3, 2])
  })

  test("has the players in their own order when the replay doesn't record weapons", () => {
    expect(slotsBackToFront({ state: { 10: { animation: [] }, 2: { animation: [] } } }, 100)).toEqual([2, 10])
  })

  test('has a player whose weapons are not recorded under one who picked one up', () => {
    const mixed = timelineOf({ 1: [[100, 'Axe']], 2: [] })

    expect(slotsBackToFront(mixed, 99)).toEqual([1, 2])
    expect(slotsBackToFront(mixed, 100)).toEqual([2, 1])
  })
})
