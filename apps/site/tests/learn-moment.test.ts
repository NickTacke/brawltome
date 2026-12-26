import { afterEach, expect, spyOn, test } from 'bun:test'
import { loadMoment } from '../src/components/learn/entry/moment'

const moment = {
  match: 'a-match',
  atMs: 1000,
  hits: [10, 20],
  stun: [true, false],
  view: { x: 0, y: 0, width: 16, height: 9 },
  art: 'codex/art/a-match/',
  wanted: [{ slot: '1', indexes: [1, 2] }, { indexes: [3] }],
  timeline: { stepMs: 16, startStep: 0, endStep: 30, positions: { every: 1, slots: [] }, state: [], bones: 'kept' },
}

let fetching: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>

const loadFrom = (response: Response) => {
  fetching = spyOn(globalThis, 'fetch').mockResolvedValue(response)

  return loadMoment('http://game.test', 'sword', new AbortController().signal)
}

afterEach(() => fetching.mockRestore())

test('a moment keeps all of its timeline', async () => {
  expect(await loadFrom(Response.json(moment))).toEqual(moment as never)
})

test('says what is wrong with a file that is no moment, and with one that is missing', async () => {
  await expect(loadFrom(Response.json({ ...moment, hits: [10] }))).rejects.toThrow('holds no moment')
  fetching.mockRestore()

  await expect(loadFrom(Response.json({ ...moment, timeline: {} }))).rejects.toThrow('no timeline')
  fetching.mockRestore()

  await expect(loadFrom(new Response('', { status: 404 }))).rejects.toThrow('answered 404')
})
