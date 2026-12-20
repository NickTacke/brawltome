import { expect, test } from 'bun:test'
import { playerStateAt, slotsOf, timelineFromReplay } from '../src/index.ts'
import { replayTimeline } from './replay-timeline-fixture.ts'

const timeline = timelineFromReplay(replayTimeline())

test('slotsOf lists the players in slot order', () => {
  expect(slotsOf({ state: { '10': { animation: [] }, '2': { animation: [] } } })).toEqual([2, 10])
})

test('playerStateAt reads each series at the step before a fractional step', () => {
  expect(playerStateAt(timeline, 1, 20.9)).toEqual({
    slot: 1,
    status: 'live',
    isInPlay: true,
    damage: 0,
    stocks: 3,
    weapon: 'Unarmed',
    move: 'NeutralLight',
    input: ['right', 'lightAttack'],
    facingRight: true,
    inAir: false,
    onWall: false,
    hitstun: false,
    dodging: false,
  })

  expect(playerStateAt(timeline, 1, 35)).toMatchObject({ damage: 45.5, hitstun: true, input: [] })
  expect(playerStateAt(timeline, 1, 65)).toMatchObject({ status: 'ko', isInPlay: false, stocks: 2 })
})

test('playerStateAt gives resting values for series a timeline lacks, and nothing for an unknown slot', () => {
  const bare = { startStep: 0, endStep: 10, animations: [], positions: { every: 1 }, state: { '1': { animation: [] } } }

  expect(playerStateAt(bare, 1, 5)).toMatchObject({ status: '', isInPlay: false, weapon: 'Unarmed', input: [] })
  expect(playerStateAt(bare, 3, 5)).toBeUndefined()
})
