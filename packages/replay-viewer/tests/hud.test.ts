import { describe, expect, test } from 'bun:test'
import type { ReplayEvent } from '@brawltome/replay-core'
import { prepareMatch, withPlayers } from '@brawltome/replay-drawing'
import { viewerTimeline } from '@brawltome/replay-drawing/testing'
import { damageColor } from '../src/damage-color'
import { bannerAt, hudRowsAt } from '../src/hud'
import { knockoutsOf } from '../src/knockouts'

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

  return hudRowsAt(match, knockouts, step).flat()
}

describe('hudRowsAt', () => {
  test("is each player's damage and stocks, in their colour and portrait", () => {
    const [first, second] = playersAt(310)

    expect(first).toMatchObject({ slot: 1, name: 'TTM | HAKAI', color: '#3b82f6', damage: 37.5, stocks: 3 })
    expect(first?.pictures).toEqual([{ url: 'https://example.com/hakai.png' }])
    expect(second).toMatchObject({ slot: 2, name: 'P2', damage: 0, stocks: 2, pictures: [] })
  })

  test('shows the face of a KO from the step a player is out of the match, and never for damage or a lost stock', () => {
    const source = viewerTimeline()
    const place = { x: 0.2, y: 0, width: 0.6, height: 0.9 }
    const head = { url: 'head.webp', ...place, ko: { url: 'ko.webp', ...place } }

    // player 1 is knocked out at 400, and out for good at 600
    const state = source.state.map((player) =>
      player.slot === 1
        ? { ...player, status: [...player.status, [600, 'eliminated'] as [number, 'eliminated']] }
        : player,
    )

    const match = withPlayers(prepareMatch({ ...source, state }), [{ slot: 1, head }, { slot: 2 }])
    const faceAt = (step: number) => hudRowsAt(match, [], step).flat()[0]?.pictures[0]?.url

    expect([0, 310, 410, 455, 599].map(faceAt)).toEqual(new Array(5).fill('head.webp'))
    expect([600, 625].map(faceAt)).toEqual(['ko.webp', 'ko.webp'])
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

  test('takes the -1 of the last KO, also with an earlier one still showing', () => {
    const { match } = matchWith()

    const twice = [
      { step: 400, slot: 1 },
      { step: 500, slot: 1 },
    ]

    expect(hudRowsAt(match, twice, 517)[0]?.[0]?.loss).toEqual({ landed: 0.5, alpha: 0.5 })
  })

  test('has a -1 for each KO of a player, not for the last alone', () => {
    const { match } = matchWith()

    const twice = [
      { step: 200, slot: 1 },
      { step: 400, slot: 1 },
    ]

    const lossAt = (step: number) => hudRowsAt(match, twice, step)[0]?.[0]?.loss

    expect(lossAt(221)).toEqual({ landed: 1, alpha: 1 })
    expect(lossAt(399)).toBeUndefined()
    expect(lossAt(421)).toEqual({ landed: 1, alpha: 1 })
  })

  test.each([
    ['none recorded', []],
    ['zero recorded', [[0, 0]] as Array<[number, number]>],
  ])('has no stocks to count in a match without them, with %s', (_, stocks) => {
    const timeline = viewerTimeline()
    const state = timeline.state.map((player) => ({ ...player, stocks }))
    const match = prepareMatch({ ...timeline, state })
    const [player] = hudRowsAt(match, knockoutsOf(match.timeline, match.slots), 421).flat()

    expect(player).toMatchObject({ slot: 1, stocks: undefined, loss: undefined })
  })

  test('is a row for each team, and one for every four without teams', () => {
    const [first] = viewerTimeline().state

    if (!first) {
      throw new Error('the fixture has no first player')
    }

    const rowsWith = (count: number, sides: number[]) => {
      const state = Array.from({ length: count }, (_, index) => ({ ...first, slot: index + 1 }))
      const players = sides.map((side, index) => ({ slot: index + 1, side }))
      const match = withPlayers(prepareMatch({ ...viewerTimeline(), state }), players)

      return hudRowsAt(match, [], 10).map((row) => row.map((player) => player.slot))
    }

    expect(rowsWith(4, [1, 2, 1, 2])).toEqual([
      [1, 3],
      [2, 4],
    ])

    expect(rowsWith(4, [1, 2, 3, 4])).toEqual([[1, 2, 3, 4]])
    expect(rowsWith(4, [])).toEqual([[1, 2, 3, 4]])

    expect(rowsWith(8, [])).toEqual([
      [1, 2, 3, 4],
      [5, 6, 7, 8],
    ])
  })

  test('calls a player without a name by their slot', () => {
    const match = withPlayers(prepareMatch(viewerTimeline()), [{ slot: 1, name: ' ' }])

    expect(hudRowsAt(match, [], 10)[0]?.map((player) => player.name)).toEqual(['P1', 'P2'])
  })
})

describe('bannerAt', () => {
  const bannerWith = (event: Partial<ReplayEvent>, step: number) => {
    const { match, knockouts } = matchWith([{ step: 400, type: 'ko', player: 1, ...event }])

    return bannerAt(match, knockouts, step)
  }

  test('tells who knocked out whom from 160 to 3040 ms after a KO', () => {
    expect(bannerWith({ killer: 2 }, 409)).toBeUndefined()
    expect(bannerWith({ killer: 2 }, 410)).toMatchObject({ step: 400, killer: 2, victim: 1 })
    expect(bannerWith({ killer: 2 }, 589)).toMatchObject({ step: 400, killer: 2, victim: 1 })
    expect(bannerWith({ killer: 2 }, 590)).toBeUndefined()
  })

  test('tells the newest of two, and each with its own killer', () => {
    const events = [
      { step: 400, type: 'ko', player: 2, killer: 1 },
      { step: 400, type: 'ko', player: 1, killer: 2 },
      { step: 420, type: 'ko', player: 2, killer: 1 },
    ]

    const { match } = matchWith(events)

    const knockouts = [
      { step: 400, slot: 1 },
      { step: 420, slot: 2 },
    ]

    expect(bannerAt(match, knockouts, 415)).toMatchObject({ step: 400, killer: 2, victim: 1 })
    expect(bannerAt(match, knockouts, 435)).toMatchObject({ step: 420, killer: 1, victim: 2 })
  })

  test('comes in over 128 ms and goes over the last 240', () => {
    const shownAt = (step: number) => {
      const banner = bannerWith({ killer: 2 }, step)

      return banner && { landed: banner.landed, alpha: banner.alpha }
    }

    expect(shownAt(410)).toEqual({ landed: 0, alpha: 0 })
    expect(shownAt(414)).toEqual({ landed: 0.5, alpha: 0.5 })
    expect(shownAt(418)).toEqual({ landed: 1, alpha: 1 })
    expect(shownAt(575)).toEqual({ landed: 1, alpha: 1 })
    expect(shownAt(582.5)).toEqual({ landed: 1, alpha: 0.5 })
  })

  test('takes the place of a line still there at once', () => {
    const events = [
      { step: 400, type: 'ko', player: 1, killer: 2 },
      { step: 420, type: 'ko', player: 2, killer: 1 },
    ]

    const { match } = matchWith(events)

    const knockouts = [
      { step: 400, slot: 1 },
      { step: 420, slot: 2 },
    ]

    expect(bannerAt(match, knockouts, 434)).toMatchObject({ step: 420, landed: 0.5, alpha: 1 })
  })

  test('tells the KO that ends the match on its last step, with the -1 beside it', () => {
    const { match } = matchWith([{ step: 625, type: 'ko', player: 1, killer: 2 }])
    const last = [{ step: 625, slot: 1 }]

    const alsoBefore = [{ step: 300, slot: 2 }, ...last]
    const [rowOfBoth] = hudRowsAt(match, alsoBefore, 625)

    expect(bannerAt(match, last, 624.9)).toBeUndefined()
    expect(bannerAt(match, last, 625)).toEqual({ step: 625, killer: 2, victim: 1, landed: 1, alpha: 1 })
    expect(rowOfBoth?.map((player) => player.loss)).toEqual([{ landed: 1, alpha: 1 }, undefined])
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
