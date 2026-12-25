import { describe, expect, test } from 'bun:test'
import type { GameEvent, Moment, PlayerNow } from '@brawltome/game-core'
import type { Verdict } from '../src/combo/attempt'
import type { RuleName } from '../src/exercise/rules'
import { createJudge } from '../src/exercise/rules'
import { momentAt } from './support/look'

type Step = { me?: Partial<PlayerNow>; them?: Partial<PlayerNow>; events?: Array<Omit<GameEvent, 'step'>> }

function momentOf(step: number, { me = {}, them = {}, events = [] }: Step): Moment {
  const moment = momentAt(
    step,
    them,
    events.map((event) => ({ ...event, step })),
  )

  return { ...moment, players: { ...moment.players, 1: { ...moment.players[1], ...me } } }
}

// what the judge says first of steps at their time, each held until the next
function judged(rule: RuleName, steps: Record<number, Step>, until: number): Verdict | undefined {
  const judge = createJudge(rule)
  let now: Step = {}

  for (let step = 0; step <= until; step++) {
    // an event is of one step alone
    now = steps[step] ?? { ...now, events: [] }

    const verdict = judge(momentOf(step, now), step)

    if (verdict) {
      return verdict
    }
  }

  return undefined
}

const attackOf = (player: number, move: string) => ({ type: 'attack', player, move })
const hitOf = (attacker: number) => ({ type: 'hit', attacker, target: 3 - attacker })

describe('back on the stage', () => {
  const falling = { isInAir: true, x: 3200 }
  const fallen = { me: { isInPlay: false } }
  const say = (steps: Record<number, Step>) => judged('back on the stage', { 0: { me: falling }, ...steps }, 60)?.text

  test('is back with both feet on it', () => {
    expect(say({ 40: { me: { isInAir: false, x: 2100 } } })).toBe('Back')
    expect(say({ 40: { me: { isInAir: true, x: 2100 } } })).toBeUndefined()
  })

  test('says what was still left', () => {
    const jumped = { me: { ...falling, airJumpsUsed: 2 } }

    expect(say({ 40: fallen })).toBe('Fell with a jump left')
    expect(say({ 20: jumped, 40: fallen })).toBe('Fell without using Rec')
    expect(say({ 20: { ...jumped, events: [attackOf(1, 'SwordAirUpHeavy')] }, 40: fallen })).toBe('Fell')
  })
})

describe('hit during their signature', () => {
  const sig = { them: { move: 'dsig' }, events: [attackOf(2, 'UnarmedHeavyDown')] }
  const over = { them: { move: '' } }
  const say = (steps: Record<number, Step>) => judged('hit during their signature', steps, 200)?.text

  test('counts from the step it can hit until they can move', () => {
    expect(say({ 30: sig, 50: { ...sig, events: [hitOf(1)] } })).toBe('Punished')
    expect(say({ 10: { events: [hitOf(1)] } })).toBe("Too early. Their dSig wasn't out yet")
    expect(say({ 30: sig, 38: { ...sig, events: [hitOf(1)] } })).toBe("Too early. Their dSig wasn't out yet")
  })

  test('says how late a hit was', () => {
    expect(say({ 30: sig, 70: over, 75: { events: [hitOf(1)] } })).toBe('6 frames late. They could move again')
    expect(say({ 30: sig, 70: over })).toBe('No hit')
  })

  test('getting hit ends it', () => {
    expect(say({ 30: sig, 45: { ...sig, events: [hitOf(2)] } })).toBe('Got hit')
  })
})

describe('hit after their dodge', () => {
  const first = { them: { isStunned: true, isInAir: true }, events: [attackOf(1, 'SwordDown'), hitOf(1)] }
  const dodge = { them: { isDodging: true, isInAir: true }, events: [{ type: 'dodge', player: 2 }] }
  const free = { them: { isInAir: true } }
  const landed = { them: { isInAir: false } }
  const say = (steps: Record<number, Step>) => judged('hit after their dodge', steps, 200)?.text

  const second = [attackOf(1, 'SwordAirSide'), hitOf(1)]

  test('counts from the dodge', () => {
    expect(say({ 5: first, 30: dodge, 45: free, 50: { ...free, events: second } })).toBe(
      'Caught, 20 frames after the dodge',
    )
  })

  test('a hit before they dodged caught nothing', () => {
    expect(say({ 5: first, 20: { ...first, events: second } })).toBe('Hit before they could dodge')
  })

  test('the first attack hitting more than once is no second one', () => {
    expect(say({ 5: first, 9: { ...first, events: [hitOf(1)] } })).toBeUndefined()
  })

  test('tells an attack into the dodge from one that never came', () => {
    const early = { ...dodge, events: [attackOf(1, 'SwordAirSide')] }

    expect(say({ 5: first, 30: dodge, 35: early, 45: free, 60: landed })).toBe('Hit into the dodge')
    expect(say({ 5: first, 30: dodge, 45: free, 60: landed })).toBe('Too late. They landed')
  })

  test('a first hit that misses, and anybody who falls, ends it', () => {
    const swing = { me: { move: 'dlight' }, events: [attackOf(1, 'SwordDown')] }

    expect(say({ 5: swing, 30: {} })).toBe('dLight missed')
    expect(say({ 5: { me: { isInPlay: false } } })).toBe('Fell')
    expect(say({ 5: first, 30: { them: { isInPlay: false } } })).toBe('No hit')
  })
})
