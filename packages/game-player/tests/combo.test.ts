import { describe, expect, test } from 'bun:test'
import { createAttempt } from '../src/combo/attempt'
import type { StringSoFar } from '../src/combo/string-counter'
import { createStringCounter } from '../src/combo/string-counter'
import type { GameEvent } from '../src/game/look'
import { attack, hit, lookAt } from './support/look'

type Played = { events: GameEvent[]; stunned: Array<[from: number, to: number]>; until: number }

// plays every step up to the last one, and says what the player was told
function play(moves: string[], { events, stunned, until }: Played) {
  const counter = createStringCounter()
  const attempt = createAttempt(moves)
  const strings: StringSoFar[] = []
  const verdicts: string[] = []

  for (let step = 1; step <= until; step++) {
    const hitstun = stunned.some(([from, to]) => step >= from && step <= to)
    const own = events.filter((event) => event.step === step)
    const hits = events.filter((event) => event.type === 'hit' && event.step <= step).length
    const look = lookAt({ step, events: own, players: { '2': { hitstun, damage: hits * 10 } } })
    const string = counter.read(look)
    const verdict = attempt.read(look, string ? [string] : [])

    if (string) {
      strings.push(string)
    }

    if (verdict) {
      verdicts.push(`${verdict.kind}: ${verdict.text}`)
    }
  }

  return { last: strings.at(-1), verdicts }
}

const downLight = [attack(10, 'SwordDown'), hit(20, 'SwordDown'), hit(30, 'SwordDownHit')]
const sideAir = (step: number) => [attack(step - 10, 'SwordAirSide'), hit(step, 'SwordAirSide')]

describe('a string', () => {
  test('counts a move that hits twice once', () => {
    const { last } = play([], { events: downLight, stunned: [[20, 50]], until: 60 })

    expect(last?.hits.map(({ move }) => move)).toEqual(['dlight'])
    expect(last?.damage).toBe(20)
  })

  test('is true while they are stunned, and for the two steps after in which no dodge protects yet', () => {
    const freeStepsBefore = (step: number) =>
      play([], { events: [...downLight, ...sideAir(step)], stunned: [[20, 50]], until: 90 }).last?.hits[1]

    expect(freeStepsBefore(50)).toMatchObject({ move: 'sair', isTrue: true, freeSteps: 0 })
    expect(freeStepsBefore(53)).toMatchObject({ isTrue: true, freeSteps: 2 })
    expect(freeStepsBefore(54)).toMatchObject({ isTrue: false, freeSteps: 3 })
  })

  test('starts again once they were free for long', () => {
    const { last } = play([], { events: [...downLight, ...sideAir(90)], stunned: [[20, 50]], until: 100 })

    expect(last?.hits.map(({ move }) => move)).toEqual(['sair'])
    expect(last?.damage).toBe(10)
  })
})

describe('a try at a combo', () => {
  const combo = ['dlight', 'sair']

  test('landed, once', () => {
    const played = { events: [...downLight, ...sideAir(48)], stunned: [[20, 80]] as Played['stunned'], until: 200 }

    expect(play(combo, played).verdicts).toEqual(['landed: Landed'])
  })

  test('says how long they were free', () => {
    const played = { events: [...downLight, ...sideAir(54)], stunned: [[20, 50]] as Played['stunned'], until: 100 }

    expect(play(combo, played).verdicts).toEqual(['late: Hit, but they were free for 3 frames'])
  })

  test('tells a miss from a move that never came', () => {
    const stunned: Played['stunned'] = [[20, 50]]
    const missed = play(combo, { events: [...downLight, attack(45, 'SwordAirSide')], stunned, until: 100 })
    const nothing = play(combo, { events: downLight, stunned, until: 100 })

    expect(missed.verdicts).toEqual(['dropped: Sair missed'])
    expect(nothing.verdicts).toEqual(['dropped: No sair'])
  })

  test('names the wrong move', () => {
    const stunned: Played['stunned'] = [[20, 80]]
    const second = [...downLight, attack(40, 'SwordAirDown'), hit(48, 'SwordAirDown')]

    expect(play(combo, { events: second, stunned, until: 100 }).verdicts).toEqual(['dropped: Dair, not sair'])
    expect(play(combo, { events: sideAir(20), stunned, until: 100 }).verdicts).toEqual(['dropped: Starts with dlight'])
  })

  test('says nothing in free play', () => {
    expect(play([], { events: downLight, stunned: [[20, 50]], until: 200 }).verdicts).toEqual([])
  })
})
