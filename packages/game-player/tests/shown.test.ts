import { expect, test } from 'bun:test'
import { afterState, afterVerdict, nothingYet } from '../src/ui/shown'

const landed = { kind: 'landed', text: 'Landed' } as const
const dropped = { kind: 'dropped', text: 'Sair missed' } as const

test('it is your turn from the start until the first verdict, which takes its place for good', () => {
  const started = afterState(afterState(nothingYet, 'loading'), 'playing')

  expect(started.isYourTurn).toBe(true)
  // a start over
  expect(afterVerdict(started, null).isYourTurn).toBe(true)

  const tried = afterVerdict(started, landed)

  expect(tried).toMatchObject({ isYourTurn: false, verdict: landed })
  expect(afterVerdict(tried, null)).toMatchObject({ isYourTurn: false, verdict: null })
  expect(afterState(started, 'watching').isYourTurn).toBe(false)
})

test('every verdict is a try', () => {
  const shown = afterVerdict(afterVerdict(afterVerdict(nothingYet, landed), null), dropped)

  expect(shown.score).toEqual({ tries: 2, landed: 1 })
})
