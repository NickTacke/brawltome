import { expect, test } from 'bun:test'
import { afterVerdict, nothingYet } from '../src/ui/shown'
import { statusText } from '../src/ui/status-text'

test('every verdict is a try', () => {
  const landed = afterVerdict(nothingYet, { kind: 'landed', text: 'Landed' })
  const dropped = afterVerdict(afterVerdict(landed, null), { kind: 'dropped', text: 'Sair missed' })

  expect(dropped.score).toEqual({ tries: 2, landed: 1 })
  expect(afterVerdict(dropped, null)).toMatchObject({ verdict: null, score: { tries: 2, landed: 1 } })
})

test('the line below says only what the picture does not show', () => {
  const untried = nothingYet.score

  expect(statusText('watching', untried, true)).toBe('')
  expect(statusText('loading', untried, true)).toBe('')
  expect(statusText('playing', untried, true)).toBe('Esc to stop')
  expect(statusText('playing', untried, false)).toBe('')
  expect(statusText('playing', { tries: 2, landed: 1 }, true)).toBe('1 of 2 landed')
  expect(statusText('watching', { tries: 2, landed: 1 }, true)).toBe('1 of 2 landed')
  expect(statusText('failed', { tries: 2, landed: 1 }, true)).toContain("didn't load")
})
