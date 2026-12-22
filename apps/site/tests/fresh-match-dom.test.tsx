import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, mock, test } from 'bun:test'
import type { MatchDetailContract } from '@brawltome/contracts'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { useFreshMatch } from '../src/components/match/use-fresh-match'
import { matchDetailOf } from './match-fixtures'

let root: Root
let container: HTMLElement

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  jest.useFakeTimers()
  shown.length = 0
  container = document.createElement('div')
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  jest.useRealTimers()
})

const read = matchDetailOf('duel-a', { state: 'queued', manifestUrl: null, baseUrl: null })
const beingRead: MatchDetailContract = { ...read, timelinePath: null }

type ReadMatch = Parameters<typeof useFreshMatch>[1]

const shown: MatchDetailContract[] = []

function Page({ match, readMatch }: { match: MatchDetailContract; readMatch: ReadMatch }) {
  shown.push(useFreshMatch(match, readMatch))

  return null
}

async function show(match: MatchDetailContract, readMatch: ReadMatch): Promise<void> {
  await act(async () => root.render(<Page match={match} readMatch={readMatch} />))
}

async function pass(ms: number): Promise<void> {
  await act(async () => {
    jest.advanceTimersByTime(ms)

    // a check reads, shows and starts the next wait one after the other
    for (let turn = 0; turn < 10; turn++) {
      await Promise.resolve()
    }
  })
}

// each check starts the wait for the next one, so time passes a check at a time
async function passInSteps(ms: number): Promise<void> {
  for (let passed = 0; passed < ms; passed += 5000) {
    await pass(5000)
  }
}

describe('a match whose file is read again', () => {
  test('is shown once the file is read, and not before', async () => {
    const answers = [beingRead, null, read]
    const readMatch = mock(async () => answers.shift() ?? null)

    await show(beingRead, readMatch)
    await passInSteps(10_000)

    expect(readMatch).toHaveBeenCalledTimes(2)
    expect(shown.at(-1)).toBe(beingRead)

    await passInSteps(60_000)

    expect(readMatch).toHaveBeenCalledTimes(3)
    expect(shown.at(-1)).toBe(read)
  })

  test('is still shown when the worker takes an hour, asked for less often by then', async () => {
    let answer = beingRead
    const readMatch = mock(async () => answer)

    await show(beingRead, readMatch)
    await passInSteps(60 * 60_000)

    // 30 checks in the first two and a half minutes, then one every 30 seconds
    expect(readMatch).toHaveBeenCalledTimes(30 + 115)
    expect(shown.at(-1)).toBe(beingRead)

    answer = read
    await passInSteps(30_000)

    expect(shown.at(-1)).toBe(read)
  })

  test('is asked for again after a check that fails', async () => {
    const readMatch = mock(async () => read)

    readMatch.mockRejectedValueOnce(new Error('offline'))

    await show(beingRead, readMatch)
    await passInSteps(10_000)

    expect(shown.at(-1)).toBe(read)
  })

  test('gives way to another match the page moves on to', async () => {
    const other = { ...beingRead, id: 'other' }

    await show(beingRead, async () => read)
    await passInSteps(5000)
    await show(other, async () => null)

    expect(shown.at(-1)).toBe(other)
  })

  test('is not asked for when its timeline is there', async () => {
    const readMatch = mock(async () => read)

    await show(read, readMatch)
    await passInSteps(60_000)

    expect(readMatch).not.toHaveBeenCalled()
    expect(shown.at(-1)).toBe(read)
  })
})
