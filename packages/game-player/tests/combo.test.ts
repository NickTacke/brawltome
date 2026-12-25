import { describe, expect, test } from 'bun:test'
import type { GameEvent } from '@brawltome/game-core'
import { createStringCounter } from '@brawltome/game-core'
import { createAttempt } from '../src/combo/attempt'
import { attack, hit, momentAt } from './support/look'

type Played = { events: GameEvent[]; stunned: Array<[from: number, to: number]>; until: number }

// plays every step up to the last one, and gives what the player was told
function verdictsOf(moves: string[], { events, stunned, until }: Played): string[] {
  const counter = createStringCounter()
  const attempt = createAttempt(moves)
  const verdicts: string[] = []

  for (let step = 1; step <= until; step++) {
    const isStunned = stunned.some(([from, to]) => step >= from && step <= to)
    const own = events.filter((event) => event.step === step)
    const hits = events.filter((event) => event.type === 'hit' && event.step <= step).length
    const moment = momentAt(step, { isStunned, damage: hits * 10 }, own)
    const string = counter.read(moment)
    const verdict = attempt.read(moment, { strings: string ? [string] : [], events: own })

    if (verdict) {
      verdicts.push(`${verdict.kind}: ${verdict.text}`)
    }
  }

  return verdicts
}

const downLight = [attack(10, 'SwordDown'), hit(20, 'SwordDown'), hit(30, 'SwordDownHit')]
const sideAir = (step: number) => [attack(step - 10, 'SwordAirSide'), hit(step, 'SwordAirSide')]

describe('a try at a combo', () => {
  const combo = ['dlight', 'sair']

  test('landed, once', () => {
    const played = { events: [...downLight, ...sideAir(48)], stunned: [[20, 80]] as Played['stunned'], until: 200 }

    expect(verdictsOf(combo, played)).toEqual(['landed: Landed'])
  })

  test('says how long they were free', () => {
    const played = { events: [...downLight, ...sideAir(54)], stunned: [[20, 50]] as Played['stunned'], until: 100 }

    expect(verdictsOf(combo, played)).toEqual(['late: Hit, but they were free for 3 frames'])
  })

  test('tells a miss from a move that never came', () => {
    const stunned: Played['stunned'] = [[20, 50]]
    const missed = verdictsOf(combo, { events: [...downLight, attack(45, 'SwordAirSide')], stunned, until: 100 })
    const nothing = verdictsOf(combo, { events: downLight, stunned, until: 100 })

    expect(missed).toEqual(['dropped: Sair missed'])
    expect(nothing).toEqual(['dropped: No sair'])
  })

  test('tells a miss that began a few steps before the picture', () => {
    const attempt = createAttempt(combo)
    const dlight = { at: 20, lastAt: 30, move: 'dlight', isTrue: true, freeSteps: 0 }
    const events = [attack(18, 'SwordDown'), hit(20, 'SwordDown'), attack(22, 'SwordAirSide')]

    attempt.read(momentAt(24), { strings: [{ hits: [dlight], damage: 10, totalDamage: 10 }], events })

    expect(attempt.read(momentAt(80), { strings: [], events: [] })?.text).toBe('Sair missed')
  })

  test('names the wrong move', () => {
    const stunned: Played['stunned'] = [[20, 80]]
    const second = [...downLight, attack(40, 'SwordAirDown'), hit(48, 'SwordAirDown')]

    expect(verdictsOf(combo, { events: second, stunned, until: 100 })).toEqual(['dropped: Dair, not sair'])
    expect(verdictsOf(combo, { events: sideAir(20), stunned, until: 100 })).toEqual(['dropped: Starts with dlight'])
  })

  test('says nothing in free play', () => {
    expect(verdictsOf([], { events: downLight, stunned: [[20, 50]], until: 200 })).toEqual([])
  })
})
