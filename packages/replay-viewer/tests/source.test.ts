import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test'
import { viewerTimeline } from '@brawltome/match-drawing/testing'
import { askAgainInMs } from '../src/source/ask-again'
import { frameMessageOf } from '../src/source/frame-message'
import { playableOf } from '../src/source/playable'
import type { ReplayAnswer } from '../src/source/replay-answer'
import { readReplayAnswer } from '../src/source/replay-answer'
import type { Ask, ReplaySource } from '../src/source/use-replay-source'
import { poll } from '../src/source/use-replay-source'
import type { Wait } from '../src/source/wait'
import { waitAfter, waitingIdOf } from '../src/source/wait'

const match = {
  mapName: 'Shadowscar Landing',
  queue: 'ranked',
  isRanked: true,
  hasTeams: false,
  durationMs: 153_216,
  players: [
    { slot: 1, side: 1, name: 'cactus', legendDisplayName: 'Sentinel' },
    { slot: 2, side: 2, name: 'Bread', legendDisplayName: 'Wu Shang' },
  ],
}

const art = { manifestUrl: 'https://art.brawltome.app/m/manifest.json', baseUrl: 'https://art.brawltome.app' }

describe('asking again', () => {
  test('covers the parse with three early asks, then every 10 s, then every 30 s, and gives up at 10 minutes', () => {
    expect(askAgainInMs(0)).toBe(3000)
    expect(askAgainInMs(3000)).toBe(5000)
    expect(askAgainInMs(8000)).toBe(5000)
    expect(askAgainInMs(13_000)).toBe(10_000)
    expect(askAgainInMs(119_000)).toBe(10_000)
    expect(askAgainInMs(120_000)).toBe(30_000)
    expect(askAgainInMs(599_000)).toBe(30_000)
    expect(askAgainInMs(600_000)).toBeNull()
  })

  test('asks 30 times in all over the ten minutes, 14 of them in the first two', () => {
    let waitedMs = 0
    let asks = 0

    for (let delayMs = askAgainInMs(0); delayMs !== null; delayMs = askAgainInMs(waitedMs)) {
      waitedMs += delayMs
      asks += 1
    }

    expect(asks).toBe(30)
  })
})

describe('the answer', () => {
  test('reads every state getReplay answers', () => {
    expect(readReplayAnswer({ state: 'parsing', id: 'a' })).toEqual({ state: 'parsing', id: 'a' })
    expect(readReplayAnswer({ state: 'drawing', id: 'a', match })?.state).toBe('drawing')

    const ready = readReplayAnswer({ state: 'ready', id: 'a', match, timeline: viewerTimeline(), art })

    expect(ready?.state).toBe('ready')

    const failed = { state: 'failed', id: 'a', reason: 'no-art', match }

    expect(readReplayAnswer(failed)).toEqual({ state: 'failed', id: 'a', reason: 'no-art', match })
  })

  test('refuses what is not an answer, such as a timeline passed on its own', () => {
    expect(readReplayAnswer(viewerTimeline())).toBeUndefined()
    expect(readReplayAnswer({ state: 'ready', id: 'a', match })).toBeUndefined()
    expect(readReplayAnswer(null)).toBeUndefined()
  })

  test('reads a reason it does not know as a failed parse', () => {
    expect(readReplayAnswer({ state: 'failed', id: 'a', reason: 'new-reason', match: null })).toMatchObject({
      reason: 'parse-failed',
    })
  })
})

describe('the frame', () => {
  const answered = (answer: unknown, wait: Wait = 'short') => {
    const read = readReplayAnswer(answer)

    if (!read) {
      throw new Error('not an answer')
    }

    return frameMessageOf({ status: 'answered', answer: read }, wait)
  }

  test('says what is happening while the replay is parsed and drawn, with the players once they are known', () => {
    expect(answered({ state: 'parsing', id: 'a' })).toMatchObject({ copy: 'Reading replay', match: null })
    expect(answered({ state: 'parsing', id: 'a', match })?.match).toEqual(match)
    expect(answered({ state: 'drawing', id: 'a', match })?.match).toBe(match)
  })

  test('promises no time for the drawing, and says so when the line is long', () => {
    expect(answered({ state: 'drawing', id: 'a', match })?.copy).toBe('Drawing the match')
    expect(answered({ state: 'drawing', id: 'a', match }, 'long')?.copy).toBe('Drawing the match. Busy right now.')
    expect(answered({ state: 'drawing', id: 'a', match }, 'very-long')?.copy).toBe('Still in line to be drawn')
  })

  test('a wait that may be over the next moment holds its line back', () => {
    expect(frameMessageOf({ status: 'loading' }, 'short')).toMatchObject({ copy: 'Loading replay', isPassing: true })
    expect(answered({ state: 'parsing', id: 'a' })?.isPassing).toBe(true)
    expect(answered({ state: 'drawing', id: 'a', match })?.isPassing).toBeUndefined()
  })

  test('names each failure in a line', () => {
    expect(answered({ state: 'failed', id: 'a', reason: 'no-timeline', match })?.copy).toBe(
      "Custom games can't be played back.",
    )

    expect(answered({ state: 'failed', id: 'a', reason: 'art-failed', match })?.copy).toBe("Couldn't draw this match.")
  })

  // a ranked replay expires once its patch is gone, and sending it again wouldn't bring it back
  test('never tells a visitor to upload an expired replay again', () => {
    expect(answered({ state: 'failed', id: 'a', reason: 'expired', match })?.copy).toBe(
      'This replay is no longer available.',
    )
  })

  test('offers to try again where trying again can help', () => {
    const gaveUp: ReplaySource = { status: 'gave-up', answer: { state: 'drawing', id: 'a', match } }

    expect(frameMessageOf({ status: 'unreachable' }, 'short')).toMatchObject({ canRetry: true })
    expect(frameMessageOf(gaveUp, 'short')).toMatchObject({ copy: 'Still drawing. Try again later.', canRetry: true })

    expect(frameMessageOf({ status: 'not-found' }, 'short')).toMatchObject({
      copy: 'Replay not found.',
      canRetry: false,
    })
  })

  test('has nothing to say once the replay can play', () => {
    expect(answered({ state: 'ready', id: 'a', match, timeline: viewerTimeline(), art })).toBeNull()
  })
})

describe('the wait', () => {
  test('is long after two minutes and very long after ten', () => {
    expect(waitAfter(0)).toBe('short')
    expect(waitAfter(119_000)).toBe('short')
    expect(waitAfter(120_000)).toBe('long')
    expect(waitAfter(599_000)).toBe('long')
    expect(waitAfter(600_000)).toBe('very-long')
  })

  test('is counted for a replay that is read or drawn, and for no other', () => {
    const answered = (answer: ReplayAnswer): ReplaySource => ({ status: 'answered', answer })

    expect(waitingIdOf(answered({ state: 'parsing', id: 'a' }))).toBe('a')
    expect(waitingIdOf(answered({ state: 'drawing', id: 'b', match }))).toBe('b')
    expect(waitingIdOf(answered({ state: 'failed', id: 'c', reason: 'expired', match }))).toBeNull()
    expect(waitingIdOf({ status: 'loading' })).toBeNull()
  })
})

describe('a replay that plays before its art', () => {
  const timeline = viewerTimeline()
  const answered = (answer: ReplayAnswer): ReplaySource => ({ status: 'answered', answer })

  test('plays from its timeline while the art is drawn, and says the legends are', () => {
    const drawing = answered({ state: 'drawing', id: 'a', match, timeline })

    expect(playableOf(drawing, 'short')).toMatchObject({ timeline, art: null, note: 'Drawing legends' })
    expect(playableOf(drawing, 'long')?.note).toBe('Drawing legends, busy')
    expect(playableOf(drawing, 'very-long')?.note).toBe('Still in line')
  })

  test('waits for art that is on its way, and gives up on a drawing that takes long', () => {
    const drawing = answered({ state: 'drawing', id: 'a', match, timeline })
    const ready = answered({ state: 'ready', id: 'a', match, timeline, art })
    const unranked = answered({ state: 'failed', id: 'a', reason: 'no-art', match, timeline })
    const gaveUp: ReplaySource = { status: 'gave-up', answer: { state: 'drawing', id: 'a', match, timeline } }

    expect(playableOf(drawing, 'short')?.waitsForArt).toBe(true)
    expect(playableOf(drawing, 'long')?.waitsForArt).toBe(false)
    expect(playableOf(ready, 'very-long')?.waitsForArt).toBe(true)
    expect(playableOf(unranked, 'short')?.waitsForArt).toBe(false)
    expect(playableOf(gaveUp, 'short')?.waitsForArt).toBe(false)
  })

  test('has nothing to play without a timeline', () => {
    expect(playableOf(answered({ state: 'drawing', id: 'a', match }), 'short')).toBeNull()
    expect(playableOf(answered({ state: 'parsing', id: 'a', match }), 'short')).toBeNull()
    expect(playableOf({ status: 'loading' }, 'short')).toBeNull()
  })

  test('plays a match whose art failed or never comes, and waits for no art then', () => {
    const failed = answered({ state: 'failed', id: 'a', reason: 'art-failed', match, timeline })
    const unranked = answered({ state: 'failed', id: 'a', reason: 'no-art', match, timeline })

    expect(playableOf(failed, 'short')).toMatchObject({ isArtComing: false, note: "Legends couldn't be drawn" })
    expect(playableOf(unranked, 'short')?.note).toBe('Unranked, portraits only')
  })

  test('a failure that leaves no match to play stays a line in the frame', () => {
    const expired = answered({ state: 'failed', id: 'a', reason: 'expired', match, timeline })

    expect(playableOf(expired, 'short')).toBeNull()
  })

  test('a ready replay plays with its art, and one given up on can be asked for again', () => {
    const ready = answered({ state: 'ready', id: 'a', match, timeline, art })
    const gaveUp: ReplaySource = { status: 'gave-up', answer: { state: 'drawing', id: 'a', match, timeline } }

    expect(playableOf(ready, 'short')).toMatchObject({ art, canAskAgain: false })
    expect(playableOf(gaveUp, 'short')).toMatchObject({ note: 'Still in line', canAskAgain: true })
  })

  test('the answer keeps a timeline that comes before the art', () => {
    expect(readReplayAnswer({ state: 'drawing', id: 'a', match, timeline })).toMatchObject({ timeline })

    expect(readReplayAnswer({ state: 'drawing', id: 'a', match, timeline: 'soon' })).toEqual({
      state: 'drawing',
      id: 'a',
      match,
    })
  })
})

describe('the re-ask loop', () => {
  type Listener = () => void

  // a document that is shown or hidden as the test says
  const page = {
    visibilityState: 'visible' as DocumentVisibilityState,
    listeners: new Set<Listener>(),
    addEventListener: (_: string, listener: Listener) => page.listeners.add(listener),
    removeEventListener: (_: string, listener: Listener) => page.listeners.delete(listener),
  }

  const documentBefore = Object.getOwnPropertyDescriptor(globalThis, 'document')

  beforeEach(() => {
    jest.useFakeTimers()
    page.visibilityState = 'visible'
    page.listeners.clear()
    Object.defineProperty(globalThis, 'document', { configurable: true, value: page })
  })

  afterEach(() => {
    jest.useRealTimers()

    if (documentBefore) {
      Object.defineProperty(globalThis, 'document', documentBefore)
    } else {
      Reflect.deleteProperty(globalThis, 'document')
    }
  })

  const drawing: ReplayAnswer = { state: 'drawing', id: 'a', match }
  const ready: ReplayAnswer = { state: 'ready', id: 'a', match, timeline: viewerTimeline(), art }

  // answers in turn, and repeats the last answer after that
  function asker(answers: Array<ReplaySource | 'busy' | Error>) {
    let count = 0

    const ask: Ask = async () => {
      const answer = answers[Math.min(count, answers.length - 1)]

      count++

      if (answer instanceof Error) {
        throw answer
      }

      return answer ?? 'busy'
    }

    return { ask, asked: () => count }
  }

  const answered = (answer: ReplayAnswer): ReplaySource => ({ status: 'answered', answer })

  async function settle(): Promise<void> {
    for (let index = 0; index < 10; index++) {
      await Promise.resolve()
    }
  }

  function start(ask: Ask, given?: ReplayAnswer) {
    const sources: ReplaySource[] = []
    const errors: Error[] = []

    const stop = poll({
      ask,
      given,
      onSource: (source) => sources.push(source),
      onError: (error) => errors.push(error),
    })

    return { sources, errors, stop }
  }

  test('asks again while the match is drawn, and stops once it is ready', async () => {
    const replies = asker([answered(drawing), answered(drawing), answered(ready)])
    const { sources } = start(replies.ask)

    await settle()
    jest.advanceTimersByTime(3000)
    await settle()
    jest.advanceTimersByTime(5000)
    await settle()
    jest.advanceTimersByTime(60_000)
    await settle()

    expect(replies.asked()).toBe(3)

    expect(sources.map((source) => (source.status === 'answered' ? source.answer.state : source.status))).toEqual([
      'drawing',
      'drawing',
      'ready',
    ])
  })

  test('a busy route and a dropped request are asked again, and the lineup stays', async () => {
    const replies = asker([answered(drawing), 'busy', new Error('offline'), answered(ready)])
    const { sources, errors } = start(replies.ask)

    await settle()

    for (const delayMs of [3000, 5000, 5000]) {
      jest.advanceTimersByTime(delayMs)
      await settle()
    }

    expect(replies.asked()).toBe(4)
    expect(errors.map((error) => error.message)).toEqual(['offline'])
    expect(sources.map((source) => source.status)).toEqual(['answered', 'answered'])
  })

  test('a first request that drops keeps the lineup the page gave', async () => {
    const replies = asker([new Error('offline'), answered(ready)])
    const { sources, errors } = start(replies.ask, drawing)

    await settle()

    expect(replies.asked()).toBe(0)

    for (const delayMs of [3000, 5000]) {
      jest.advanceTimersByTime(delayMs)
      await settle()
    }

    expect(errors.map((error) => error.message)).toEqual(['offline'])
    expect(sources.map((source) => source.status)).toEqual(['answered'])
  })

  test('waits for a hidden tab to be shown before it asks again', async () => {
    const replies = asker([answered(drawing)])

    start(replies.ask)
    await settle()
    page.visibilityState = 'hidden'
    jest.advanceTimersByTime(60_000)
    await settle()

    expect(replies.asked()).toBe(1)

    page.visibilityState = 'visible'

    for (const listener of page.listeners) {
      listener()
    }

    await settle()

    expect(replies.asked()).toBe(2)
  })

  test('asks nothing more once stopped', async () => {
    const replies = asker([answered(drawing)])
    const { stop } = start(replies.ask)

    await settle()
    stop()
    jest.advanceTimersByTime(60_000)
    await settle()

    expect(replies.asked()).toBe(1)
    expect(page.listeners.size).toBe(0)
  })

  test('gives up after ten minutes of drawing, keeping the lineup', async () => {
    const replies = asker([answered(drawing)])
    const { sources } = start(replies.ask)

    for (let waitedSec = 0; waitedSec <= 640; waitedSec += 1) {
      jest.advanceTimersByTime(1000)
      await settle()
    }

    expect(sources.at(-1)).toEqual({ status: 'gave-up', answer: drawing })
    expect(replies.asked()).toBe(31)
  })
})
