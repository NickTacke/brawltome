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

function Page({
  match,
  readMatch,
  reload,
}: {
  match: MatchDetailContract
  readMatch: ReadMatch
  reload: () => Promise<void>
}) {
  useFreshMatch(match, readMatch, reload)

  return null
}

async function pass(ms: number): Promise<void> {
  await act(async () => {
    jest.advanceTimersByTime(ms)

    // a check reads, reloads and starts the next wait one after the other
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
  test('is loaded anew once the file is read, and not before', async () => {
    const answers = [beingRead, null, read]
    const readMatch = mock(async () => answers.shift() ?? null)
    const reload = mock(async () => {})

    await act(async () => root.render(<Page match={beingRead} readMatch={readMatch} reload={reload} />))
    await pass(5000)
    await pass(5000)

    expect(readMatch).toHaveBeenCalledTimes(2)
    expect(reload).not.toHaveBeenCalled()

    await pass(5000)
    await pass(60_000)

    expect(readMatch).toHaveBeenCalledTimes(3)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  test('is still loaded anew when the worker takes an hour, asked for less often by then', async () => {
    let answer = beingRead
    const readMatch = mock(async () => answer)
    const reload = mock(async () => {})

    await act(async () => root.render(<Page match={beingRead} readMatch={readMatch} reload={reload} />))
    await passInSteps(60 * 60_000)

    // 30 checks in the first two and a half minutes, then one every 30 seconds
    expect(readMatch).toHaveBeenCalledTimes(30 + 115)
    expect(reload).not.toHaveBeenCalled()

    answer = read
    await passInSteps(30_000)

    expect(reload).toHaveBeenCalledTimes(1)
  })

  test('a reload that fails is tried again', async () => {
    const reload = mock(async () => {})

    reload.mockRejectedValueOnce(new Error('offline'))

    await act(async () => root.render(<Page match={beingRead} readMatch={async () => read} reload={reload} />))
    await passInSteps(20_000)

    expect(reload).toHaveBeenCalledTimes(2)
  })

  test('is not asked for when its timeline is there', async () => {
    const readMatch = mock(async () => read)

    await act(async () => root.render(<Page match={read} readMatch={readMatch} reload={async () => {}} />))
    await pass(60_000)

    expect(readMatch).not.toHaveBeenCalled()
  })
})
