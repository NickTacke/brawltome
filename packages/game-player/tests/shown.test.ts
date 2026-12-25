import { expect, test } from 'bun:test'
import { afterVerdict, nothingYet } from '../src/ui/shown'
import { scoreText, statusText } from '../src/ui/status-text'

test('every verdict is a try', () => {
  const landed = afterVerdict(nothingYet, { kind: 'landed', text: 'Landed' })
  const dropped = afterVerdict(afterVerdict(landed, null), { kind: 'dropped', text: 'Sair missed' })

  expect(dropped.score).toEqual({ tries: 2, landed: 1 })
  expect(afterVerdict(dropped, null)).toMatchObject({ verdict: null, score: { tries: 2, landed: 1 } })
})

test('the line below says only what the picture does not show', () => {
  expect(statusText('watching', true)).toBe('')
  expect(statusText('loading', true)).toBe('')
  expect(statusText('playing', true)).toBe('R starts over, Esc stops')
  expect(statusText('playing', false)).toBe('')
  expect(statusText('failed', true)).toContain("didn't load")
})

test('the tries are counted next to the keys', () => {
  expect(scoreText({ tries: 2, landed: 1 })).toBe('1 of 2 landed')
})
