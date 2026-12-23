import { describe, expect, test } from 'bun:test'
import type { ReplayEvent } from '@brawltome/replay-core'
import { damageColor } from '../src/damage-color'
import { bannerAt, hudPlayersAt } from '../src/hud'
import { knockoutsOf } from '../src/knockouts'
import { prepareMatch, withPlayers } from '../src/match'
import { viewerTimeline } from './fixture'

// player 1 is knocked out at 400 and back at 450
function matchWith(events: ReplayEvent[] = []) {
  const match = withPlayers(prepareMatch({ ...viewerTimeline(), events }), [
    { slot: 1, name: 'TTM | HAKAI', color: '#3b82f6', portraitUrl: 'https://example.com/hakai.png' },
    { slot: 2 },
  ])

  return { match, knockouts: knockoutsOf(match.timeline, match.slots) }
}

const playersAt = (step: number) => {
  const { match, knockouts } = matchWith()

  return hudPlayersAt(match, knockouts, step)
}

describe('hudPlayersAt', () => {
  test("is each player's damage and stocks, in their colour and portrait", () => {
    const [first, second] = playersAt(310)

    expect(first).toMatchObject({ slot: 1, name: 'TTM | HAKAI', color: '#3b82f6', damage: 37.5, stocks: 3 })
    expect(first?.portraitUrl).toBe('https://example.com/hakai.png')
    expect(second).toMatchObject({ slot: 2, name: 'P2', damage: 0, stocks: 2, portraitUrl: undefined })
  })

  test('has no damage left from the KO on', () => {
    expect(playersAt(399)[0]?.damage).toBe(37.5)
    expect(playersAt(400)[0]?.damage).toBe(0)
  })

  test('takes a -1 up onto the portrait after a KO, and lets it fade there', () => {
    const lossAt = (step: number) => playersAt(step)[0]?.loss

    expect(lossAt(412)).toBeUndefined()
    expect(lossAt(417)).toEqual({ landed: 0.5, alpha: 0.5 })
    expect(lossAt(421)).toEqual({ landed: 1, alpha: 1 })
    expect(lossAt(514)).toEqual({ landed: 1, alpha: 1 })
    expect(lossAt(521.5)).toEqual({ landed: 1, alpha: 0.5 })
    expect(lossAt(529)).toBeUndefined()
    expect(playersAt(421)[1]?.loss).toBeUndefined()
  })
})

describe('bannerAt', () => {
  const bannerWith = (event: Partial<ReplayEvent>, step: number) => {
    const { match, knockouts } = matchWith([{ step: 400, type: 'ko', player: 1, ...event }])

    return bannerAt(match, knockouts, step)
  }

  test('tells who knocked out whom from 160 to 3040 ms after a KO', () => {
    expect(bannerWith({ killer: 2 }, 409)).toBeUndefined()
    expect(bannerWith({ killer: 2 }, 410)).toEqual({ step: 400, killer: 2, victim: 1 })
    expect(bannerWith({ killer: 2 }, 589)).toEqual({ step: 400, killer: 2, victim: 1 })
    expect(bannerWith({ killer: 2 }, 590)).toBeUndefined()
  })

  test('tells of no one who fell out alone', () => {
    expect(bannerWith({}, 420)).toBeUndefined()
    expect(bannerWith({ killer: null }, 420)).toBeUndefined()
    expect(bannerWith({ killer: 1 }, 420)).toBeUndefined()
  })
})

test.each([
  [0, 'rgb(255, 255, 255)'],
  [25, 'rgb(255, 255, 128)'],
  [50, 'rgb(255, 255, 0)'],
  [82.48, 'rgb(255, 189, 0)'],
  [150, 'rgb(255, 0, 0)'],
  [230.34, 'rgb(160, 0, 0)'],
  [400, 'rgb(74, 0, 0)'],
])("%d damage has the game's colour", (damage, color) => {
  expect(damageColor(damage)).toBe(color)
})
