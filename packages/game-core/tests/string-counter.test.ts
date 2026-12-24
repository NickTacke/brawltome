import { expect, test } from 'bun:test'
import type { GameEvent } from '../src/look'
import { momentOf } from '../src/moment'
import type { StringSoFar } from '../src/string-counter'
import { createStringCounter } from '../src/string-counter'
import { attack, hit, lookAt } from './support/look'

// the last thing the counter said, with the other player stunned from step 20 to 50
function stringAfter(events: GameEvent[], until: number): StringSoFar | undefined {
  const counter = createStringCounter()
  let last: StringSoFar | undefined

  for (let step = 1; step <= until; step++) {
    const own = events.filter((event) => event.step === step)
    const hits = events.filter((event) => event.type === 'hit' && event.step <= step).length
    const players = { '2': { hitstun: step >= 20 && step <= 50, damage: hits * 10 } }

    last = counter.read(momentOf(lookAt({ step, events: own, players }))) ?? last
  }

  return last
}

const downLight = [attack(10, 'SwordDown'), hit(20, 'SwordDown'), hit(30, 'SwordDownHit')]
const sideAir = (step: number) => [attack(step - 10, 'SwordAirSide'), hit(step, 'SwordAirSide')]

test('a move that hits twice counts once', () => {
  const string = stringAfter(downLight, 60)

  expect(string?.hits.map(({ move }) => move)).toEqual(['dlight'])
  expect(string?.damage).toBe(20)
})

test('a hit is true in the stun, and for the two steps after in which no dodge protects yet', () => {
  const secondHitAt = (step: number) => stringAfter([...downLight, ...sideAir(step)], 90)?.hits[1]

  expect(secondHitAt(50)).toMatchObject({ move: 'sair', isTrue: true, freeSteps: 0 })
  expect(secondHitAt(53)).toMatchObject({ isTrue: true, freeSteps: 2 })
  expect(secondHitAt(54)).toMatchObject({ isTrue: false, freeSteps: 3 })
})

test('a new string starts once they were free for long', () => {
  const string = stringAfter([...downLight, ...sideAir(90)], 100)

  expect(string?.hits.map(({ move }) => move)).toEqual(['sair'])
  expect(string).toMatchObject({ damage: 10, totalDamage: 30 })
})

test('another play starts with no string', () => {
  const counter = createStringCounter()
  const players = { '2': { hitstun: true, damage: 10 } }
  const read = (events: GameEvent[]) => counter.read(momentOf(lookAt({ step: 20, events, players })))

  read([hit(20, 'SwordDown')])

  expect(read([hit(20, 'SwordAirSide')])?.hits.map(({ move }) => move)).toEqual(['sair'])
})

test('a moment says what each player is doing', () => {
  const { players, isOver } = momentOf(lookAt({ step: 9, players: { '2': { status: 'eliminated' } } }))

  expect(players[1]).toMatchObject({ x: 3, y: 4, weapon: 'Sword', move: 'sair', status: 'live', isStunned: false })
  expect(isOver).toBe(true)
})

test('someone a move has hold of is still in play, and someone who respawns is not yet', () => {
  const isInPlay = (status: string) => momentOf(lookAt({ step: 9, players: { '2': { status } } })).players[2].isInPlay

  expect(['live', 'held', 'ko', 'respawning', 'eliminated'].filter(isInPlay)).toEqual(['live', 'held'])
})
