import { describe, expect, test } from 'bun:test'
import type { Button, GameEvent } from '@brawltome/game-core'
import { createStringCounter } from '@brawltome/game-core'
import type { Tried } from '../src/combo/attempt'
import { createAttempt } from '../src/combo/attempt'
import type { Pressed } from '../src/game/messages'
import { attack, hit, momentAt } from './support/look'

type Played = { events: GameEvent[]; presses?: Pressed[]; stunned: Array<[from: number, to: number]>; until?: number }

// plays every step up to the last one, and gives what the player was told
function verdictsOf(tried: Tried, { events, presses = [], stunned, until = 200 }: Played): string[] {
  const counter = createStringCounter()
  const attempt = createAttempt(tried)
  const verdicts: string[] = []

  for (let step = 1; step <= until; step++) {
    const isStunned = stunned.some(([from, to]) => step >= from && step <= to)
    const own = events.filter((event) => event.step === step)
    const hits = events.filter((event) => event.type === 'hit' && event.step <= step).length
    const moment = momentAt(step, { isStunned, damage: hits * 10 }, own)
    const string = counter.read(moment)
    const strings = string ? [string] : []
    const verdict = attempt.read(moment, { strings, events: own, presses: presses.filter((one) => one.step === step) })

    if (verdict) {
      verdicts.push(`${verdict.kind}: ${verdict.text}`)
    }
  }

  return verdicts
}

// hits for the last time on step 30
const downLight = [attack(10, 'SwordDown'), hit(20, 'SwordDown'), hit(30, 'SwordDownHit')]
const sideAir = (step: number) => [attack(step - 10, 'SwordAirSide'), hit(step, 'SwordAirSide')]
const combo: Tried = { inputs: ['dlight', 'jump', 'sair'], moves: ['dlight', 'sair'] }

describe('a try at a combo with windows', () => {
  const measured: Tried = {
    ...combo,
    windows: [
      [{ after: [], first: 4, last: 6 }],
      [4, 5, 6].map((step) => ({ after: [step], first: step, last: 12 - step })),
    ],
  }

  const press = (step: number, ...buttons: Button[]): Pressed => ({ step: 30 + step, buttons, held: buttons })
  const opener: Pressed = { step: 10, buttons: ['light'], held: ['down', 'light'] }
  const stunned: Played['stunned'] = [[20, 80]]
  const landing = [...downLight, ...sideAir(48)]
  const inTime = [press(4, 'jump'), press(8, 'light')]

  const tell = (events: GameEvent[], presses: Pressed[], own = stunned) =>
    verdictsOf(measured, { events, presses: [opener, ...presses], stunned: own })

  test('landed, once', () => {
    expect(tell(landing, inTime)).toEqual(['landed: Landed'])
  })

  test('the first hit was another move', () => {
    expect(tell(sideAir(20), [])).toEqual(['dropped: Starts with dLight'])
  })

  test('a press that never came', () => {
    expect(tell(downLight, [])).toEqual(['dropped: No jump'])
    expect(tell(downLight, [press(4, 'jump')])).toEqual(['dropped: No sAir'])
  })

  test('a press before its window, which nothing after it is blamed for', () => {
    const missed = [...downLight, attack(40, 'SwordAirSide')]

    expect(tell(missed, [press(0, 'jump'), press(8, 'light')])).toEqual(['dropped: Jump 4 frames early'])
    expect(tell(missed, [press(3, 'jump'), press(8, 'light')])).toEqual(['dropped: Jump 1 frame early'])
    expect(tell(missed, [press(5, 'jump'), press(5, 'light')])).toEqual(['dropped: sAir missed'])
  })

  test('a press after its window', () => {
    expect(tell(downLight, [press(4, 'jump'), press(10, 'light')])).toEqual(['dropped: sAir 2 frames late'])
  })

  test('a hit so late that the game starts another string with it', () => {
    const free: Played['stunned'] = [[20, 50]]
    const lateLight = [press(4, 'jump'), press(36, 'light')]
    const tellHitAt = (step: number) => tell([...downLight, ...sideAir(step)], lateLight, free)

    // 25 to 28 steps after the stun
    expect([75, 76, 77, 78].map(tellHitAt)).toEqual([
      ['late: sAir too late'],
      ['dropped: sAir too late'],
      ['dropped: sAir too late'],
      ['dropped: sAir too late'],
    ])

    // the opener again
    const again = [...downLight, attack(66, 'SwordDown'), hit(76, 'SwordDown')]

    expect(tell(again, [press(36, 'light')], free)).toEqual(['dropped: No jump'])
  })

  test('up to 15 frames it says how many', () => {
    expect(tell(downLight, [press(-11, 'jump')])).toEqual(['dropped: Jump 15 frames early'])
    expect(tell(downLight, [press(-12, 'jump')])).toEqual(['dropped: Jump too early'])
    expect(tell(downLight, [press(4, 'jump'), press(23, 'light')])).toEqual(['dropped: sAir 15 frames late'])
    expect(tell(downLight, [press(4, 'jump'), press(24, 'light')])).toEqual(['dropped: sAir too late'])
  })

  test('what came before the opener that hit is no part of the try', () => {
    const whiffed = [attack(2, 'SwordDown'), ...downLight]

    expect(tell(whiffed, [{ step: 5, buttons: ['jump'], held: ['jump'] }])).toEqual(['dropped: No jump'])
  })

  test('off, though the game counted every hit true', () => {
    expect(tell(landing, [press(4, 'jump'), press(9, 'light')])).toEqual(['late: sAir 1 frame late'])
    expect(tell(landing, [press(3, 'jump'), press(8, 'light')])).toEqual(['late: Jump 1 frame early'])
  })

  test('in time, and another move came out', () => {
    const wrong = [...downLight, attack(40, 'SwordAir')]

    expect(tell([...wrong, hit(48, 'SwordAir')], inTime)).toEqual(['dropped: nAir, not sAir'])
    expect(tell(wrong, inTime)).toEqual(['dropped: nAir, not sAir'])
  })

  test('in time, and the game counted them free', () => {
    const free: Played['stunned'] = [[20, 50]]

    expect(tell([...downLight, ...sideAir(56)], inTime, free)).toEqual(['late: sAir 3 frames late'])
    expect(tell([...downLight, ...sideAir(54)], inTime, free)).toEqual(['late: sAir 1 frame late'])
  })

  test('in time, and it hit nothing', () => {
    expect(tell([...downLight, attack(40, 'SwordAirSide')], inTime)).toEqual(['dropped: sAir missed'])

    expect(tell([...downLight, attack(40, 'SwordAirSide'), attack(52, 'SwordNeutral')], inTime)).toEqual([
      'dropped: sAir missed',
    ])

    expect(tell(downLight, inTime)).toEqual(['dropped: sAir missed'])
  })

  test('a start over forgets what was pressed', () => {
    const attempt = createAttempt(measured)
    const dlight = { at: 20, lastAt: 30, move: 'dlight', isTrue: true, freeSteps: 0 }
    const strings = [{ hits: [dlight], damage: 10, totalDamage: 10 }]

    attempt.read(momentAt(34), { strings: [], events: [], presses: [opener, press(4, 'jump')] })
    attempt.clear()
    attempt.read(momentAt(30), { strings, events: downLight, presses: [opener] })

    expect(attempt.read(momentAt(80), { strings: [], events: [], presses: [] })?.text).toBe('No jump')
  })
})

describe('a try at a combo of files without windows', () => {
  test('landed, once', () => {
    expect(verdictsOf(combo, { events: [...downLight, ...sideAir(48)], stunned: [[20, 80]] })).toEqual([
      'landed: Landed',
    ])
  })

  test('says how late it was', () => {
    const played: Played = { events: [...downLight, ...sideAir(56)], stunned: [[20, 50]], until: 100 }

    expect(verdictsOf(combo, played)).toEqual(['late: sAir 3 frames late'])
  })

  test('tells a miss from a move that never came', () => {
    const stunned: Played['stunned'] = [[20, 50]]
    const missed = verdictsOf(combo, { events: [...downLight, attack(45, 'SwordAirSide')], stunned })
    const nothing = verdictsOf(combo, { events: downLight, stunned })
    const other = verdictsOf(combo, { events: [...downLight, attack(45, 'SwordAir')], stunned })

    expect(missed).toEqual(['dropped: sAir missed'])
    expect(nothing).toEqual(['dropped: No sAir'])
    expect(other).toEqual(['dropped: No sAir'])
  })

  test('a hit so late that the game starts another string with it is a miss, as one later still', () => {
    const tellHitAt = (step: number) =>
      verdictsOf(combo, { events: [...downLight, ...sideAir(step)], stunned: [[20, 50]] })

    expect([76, 77, 78].map(tellHitAt)).toEqual([
      ['dropped: sAir missed'],
      ['dropped: sAir missed'],
      ['dropped: sAir missed'],
    ])
  })

  test('tells the end of a string from the start of the next one in one picture', () => {
    const attempt = createAttempt(combo)
    const dlight = { at: 20, lastAt: 30, move: 'dlight', isTrue: true, freeSteps: 0 }
    const sair = { ...dlight, at: 76, lastAt: 76, move: 'sair' }
    const strings = [dlight, sair].map((one) => ({ hits: [one], damage: 10, totalDamage: 10 }))
    const events = [...downLight, ...sideAir(76)]

    expect(attempt.read(momentAt(76), { strings, events, presses: [] })?.text).toBe('sAir missed')
  })

  test('tells a miss that began a few steps before the picture', () => {
    const attempt = createAttempt(combo)
    const dlight = { at: 20, lastAt: 30, move: 'dlight', isTrue: true, freeSteps: 0 }
    const events = [attack(18, 'SwordDown'), hit(20, 'SwordDown'), attack(22, 'SwordAirSide')]

    attempt.read(momentAt(24), { strings: [{ hits: [dlight], damage: 10, totalDamage: 10 }], events, presses: [] })

    expect(attempt.read(momentAt(80), { strings: [], events: [], presses: [] })?.text).toBe('sAir missed')
  })

  test('names the wrong move', () => {
    const stunned: Played['stunned'] = [[20, 80]]
    const second = [...downLight, attack(40, 'SwordAirDown'), hit(48, 'SwordAirDown')]

    expect(verdictsOf(combo, { events: second, stunned })).toEqual(['dropped: dAir, not sAir'])
    expect(verdictsOf(combo, { events: sideAir(20), stunned })).toEqual(['dropped: Starts with dLight'])
  })

  test('says nothing in free play', () => {
    expect(verdictsOf({ inputs: [], moves: [] }, { events: downLight, stunned: [[20, 50]] })).toEqual([])
  })
})
