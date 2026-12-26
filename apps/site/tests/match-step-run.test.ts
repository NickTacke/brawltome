import { describe, expect, test } from 'bun:test'
import type { Lead } from '@brawltome/contracts'
import type { Clip } from '../src/components/match/page/clips/clip'
import type { StoryMoment } from '../src/components/match/page/match-story'
import type { Review } from '../src/components/match/page/review/use-review'
import { leadMove } from '../src/components/match/page/steps/lead-move'
import type { MarkSet } from '../src/components/match/page/steps/read-step-run'
import { panelStepOf, runOfOpening, runOfReview, runOfSet } from '../src/components/match/page/steps/read-step-run'
import { weaponOfMove } from '../src/components/match/weapon-icon'

function leadOf(kind: Lead['kind'], action: string | null): Lead {
  return { kind, action, beforeMs: 120, wasInAir: false, attackBeforeMs: null }
}

function momentAt(index: number): StoryMoment {
  return {
    index,
    key: `${index}`,
    startMs: index * 1000,
    endMs: index * 1000 + 400,
    attacker: 1,
    victim: 0,
    damage: 20,
    hits: [],
    ko: null,
    lead: null,
  }
}

const moments = [momentAt(0), momentAt(1), momentAt(2)]

// a review of two habits' moments and one lost stock, standing on the given stop
function reviewAt(index: number | null): Review {
  const groups = [
    { name: 'Rec punished', stops: [moments[0], moments[1]] },
    { name: 'Stock 1', stops: [moments[2]] },
  ]

  const current = index === null ? null : (moments[index] ?? null)

  return {
    current,
    group: groups.find((group) => current !== null && group.stops.includes(current)) ?? null,
    index,
    count: moments.length,
    step: () => {},
    start: () => {},
    again: () => {},
    leave: () => {},
  } as unknown as Review
}

function setOf(count: number): MarkSet {
  const clip: Clip = {
    key: 'moment-1',
    startMs: 900,
    endMs: 1400,
    slots: [0, 1],
    attacker: 1,
    hits: [],
    damage: 20,
    ko: null,
  }

  return {
    title: 'Stocks',
    name: 'Stock 2',
    clip,
    index: 0,
    count,
    step: () => {},
    replay: () => {},
    goBack: () => {},
  }
}

describe('the move that got a player hit', () => {
  test('an attack is said in the players notation with its weapon', () => {
    expect(leadMove(leadOf('whiff', 'Katars recovery'))).toEqual({ code: 'Rec', weapon: 'Katar' })
    expect(leadMove(leadOf('swing', 'Rocket Lance side light'))).toEqual({ code: 'sLight', weapon: 'RocketLance' })
  })

  test('a dodge, a landing and a movement are one word without a weapon', () => {
    expect(leadMove(leadOf('dodge', 'up and left'))).toEqual({ code: 'Dodge', weapon: null })
    expect(leadMove(leadOf('landing', null))).toEqual({ code: 'Landing', weapon: null })
    expect(leadMove(leadOf('free', 'jumped'))).toEqual({ code: 'Jump', weapon: null })
  })

  test('nothing to name says nothing', () => {
    expect(leadMove(null)).toBeNull()
    expect(leadMove(leadOf('free', null))).toBeNull()
    expect(leadMove(leadOf('trade', 'Sword neutral light'))).toBeNull()
  })

  test('a move that names no weapon has none', () => {
    expect(weaponOfMove('side light')).toBeNull()
  })
})

describe('stepping through a review', () => {
  test('a stop is counted within its own group', () => {
    expect(runOfReview(reviewAt(1))?.place).toEqual({ index: 1, count: 2 })
    expect(runOfReview(reviewAt(2))?.place).toBeNull()
  })

  test('the first stop has nowhere to go back to', () => {
    expect(runOfReview(reviewAt(0))?.previous?.isOn).toBe(false)
    expect(runOfReview(reviewAt(1))?.previous?.isOn).toBe(true)
  })

  test('the last stop ends the review where the others go on', () => {
    const middle = runOfReview(reviewAt(1))
    const last = runOfReview(reviewAt(2))

    expect(middle?.onward.label).toBe('Next')
    expect(middle?.leave?.label).toBe('Close')
    expect(last?.onward.label).toBe('Done')
    expect(last?.leave).toBeNull()
  })

  test('the panel starts the review, then goes on from its stop', () => {
    const before = reviewAt(null)
    const during = reviewAt(0)

    expect(panelStepOf(before, runOfReview(before), true)).toMatchObject({ label: 'Start review', keyName: null })
    expect(panelStepOf(during, runOfReview(during), true)).toMatchObject({ label: 'Next', keyName: 'N' })
    // the key goes through what is watched instead
    expect(panelStepOf(during, runOfReview(during), false).keyName).toBeNull()
  })
})

describe('stepping through the openings', () => {
  const drive = { shown: moments, step: () => {}, replay: () => {}, close: () => {} }

  test('nothing is said before one was pressed', () => {
    expect(runOfOpening(moments, { ...drive, opened: null })).toBeNull()
  })

  test('a pressed one is counted within what the list shows', () => {
    const run = runOfOpening(moments, { ...drive, opened: 2, shown: [moments[1], moments[2]] })

    expect(run?.place).toEqual({ index: 1, count: 2 })
    expect(run?.onward.label).toBe('Done')
    expect(run?.previous?.isOn).toBe(true)
  })

  test('one the list was narrowed away from can still go on', () => {
    const run = runOfOpening(moments, { ...drive, opened: 0, shown: [moments[2]] })

    expect(run?.place).toBeNull()
    expect(run?.onward.label).toBe('Next')
  })
})

describe('stepping through a mark set', () => {
  test('a set of several goes on and leads back to its section', () => {
    const run = runOfSet(setOf(4), moments)

    expect(run?.place).toEqual({ index: 0, count: 4 })
    expect(run?.onward.label).toBe('Next')
    expect(run?.previous?.isOn).toBe(true)
    expect(run?.leave?.label).toBe('Back to stocks')
  })

  test('a set of one only leads back', () => {
    const run = runOfSet(setOf(1), moments)

    expect(run?.place).toBeNull()
    expect(run?.onward.label).toBe('Back to stocks')
    expect(run?.previous).toBeNull()
    expect(run?.leave).toBeNull()
  })

  test('a clip made of a moment says who got hit', () => {
    expect(runOfSet(setOf(1), moments)?.called.victim).toBe(0)
  })
})
