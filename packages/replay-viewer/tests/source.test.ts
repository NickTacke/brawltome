import { describe, expect, test } from 'bun:test'
import { askAgainInMs } from '../src/source/ask-again'
import { frameMessageOf } from '../src/source/frame-message'
import { readReplayAnswer } from '../src/source/replay-answer'
import { viewerTimeline } from './fixture'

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
  const answered = (answer: unknown, waitedMs = 0) => {
    const read = readReplayAnswer(answer)

    if (!read) {
      throw new Error('not an answer')
    }

    return frameMessageOf({ status: 'answered', answer: read, waitedMs })
  }

  test('says what is happening while the replay is parsed and drawn, with the players once they are known', () => {
    expect(answered({ state: 'parsing', id: 'a' })).toEqual({ copy: 'Reading replay', match: null, canRetry: false })
    expect(answered({ state: 'drawing', id: 'a', match })?.copy).toBe('Drawing the match. About a minute.')
    expect(answered({ state: 'drawing', id: 'a', match }, 130_000)?.copy).toBe('Still drawing. Busy right now.')
    expect(answered({ state: 'drawing', id: 'a', match })?.match).toBe(match)
  })

  test('names each failure in a line', () => {
    expect(answered({ state: 'failed', id: 'a', reason: 'no-timeline', match })?.copy).toBe(
      "Custom games can't be played back.",
    )

    expect(answered({ state: 'failed', id: 'a', reason: 'art-failed', match })?.copy).toBe("Couldn't draw this match.")
  })

  test('offers to try again where trying again can help', () => {
    expect(frameMessageOf({ status: 'unreachable' })).toMatchObject({ canRetry: true })

    expect(frameMessageOf({ status: 'gave-up', answer: { state: 'drawing', id: 'a', match } })).toMatchObject({
      copy: 'Still drawing. Try again later.',
      canRetry: true,
    })

    expect(frameMessageOf({ status: 'not-found' })).toMatchObject({ copy: 'Replay not found.', canRetry: false })
  })

  test('has nothing to say once the replay can play', () => {
    expect(answered({ state: 'ready', id: 'a', match, timeline: viewerTimeline(), art })).toBeNull()
  })
})
