import { describe, expect, test } from 'bun:test'
import type { RingCount } from '../src/components/match/page/below/ring-geometry'
import { fanExtent, layoutOf, ringFrame } from '../src/components/match/page/below/ring-geometry'
import { narrowWords, placeSide, wideWords } from '../src/components/match/page/below/side-place'

const placeIn = (counts: RingCount[], side: 'towards' | 'away') =>
  placeSide(ringFrame, layoutOf(ringFrame, counts, true), counts, side)

describe('where the words of a side stand', () => {
  test('beside its pieces, just past the longest, when those are short', () => {
    const counts: RingCount[] = [
      { way: 'up', total: 20 },
      { way: 'out', total: 2 },
      { way: 'up-out', total: 1 },
    ]

    const layout = layoutOf(ringFrame, counts, true)
    const place = placeSide(ringFrame, layout, counts, 'away')

    expect(place.at).toBe('beside')
    expect(place.out).toBeCloseTo(layout.reachOf('out', 2) + 8)
    expect(place.out + wideWords.wide).toBeLessThanOrEqual(ringFrame.middle.x)
  })

  test('beside the middle ring for a side nothing went to', () => {
    const place = placeIn([{ way: 'up', total: 3 }], 'towards')

    expect(place.at).toBe('beside')
  })

  test('over a long piece straight to the side, clear of it and of the diagonal over it', () => {
    const counts: RingCount[] = [
      { way: 'in', total: 14 },
      { way: 'up-in', total: 3 },
      { way: 'down-in', total: 6 },
    ]

    const layout = layoutOf(ringFrame, counts, true)
    const place = placeSide(ringFrame, layout, counts, 'towards')

    if (place.at !== 'over') {
      throw new Error(`the words stand ${place.at}`)
    }

    const { over } = fanExtent(layout, counts, 'towards', place.out, place.out + wideWords.wide)

    expect(place.up).toBeGreaterThan(over)
    expect(place.up).toBeLessThan(over + 12)
  })

  test('under the pieces when the diagonal over them is the longer one', () => {
    const place = placeIn(
      [
        { way: 'in', total: 10 },
        { way: 'up-in', total: 12 },
      ],
      'towards',
    )

    expect(place.at).toBe('under')
  })

  test('never under the title, which is over the side away from the enemy', () => {
    const counts: RingCount[] = [
      { way: 'out', total: 4 },
      { way: 'up-out', total: 12 },
      { way: 'down-out', total: 14 },
    ]

    const bothLong: RingCount[] = [
      { way: 'up-out', total: 12 },
      { way: 'down-out', total: 11 },
    ]

    expect(placeIn(counts, 'away').at).toBe('under')
    expect(placeIn(bothLong, 'away').at).toBe('under')
  })
})

describe('where the words of a side stand in a small drawing', () => {
  const counts: RingCount[] = [
    { way: 'in', total: 8 },
    { way: 'up-in', total: 2 },
    { way: 'out', total: 5 },
    { way: 'down-out', total: 3 },
  ]

  const layout = layoutOf(ringFrame, counts, true)

  test('they take more room, and still end before the enemies and the edge', () => {
    const towards = placeSide(ringFrame, layout, counts, 'towards', narrowWords)
    const away = placeSide(ringFrame, layout, counts, 'away', narrowWords)
    const enemiesFrom = ringFrame.size.width - ringFrame.towardsRoom - ringFrame.middle.x

    expect(towards.out + narrowWords.wide).toBeLessThan(enemiesFrom)
    expect(away.out + narrowWords.wide).toBeLessThanOrEqual(ringFrame.middle.x)
  })

  test('they are clear of every piece of their side that is as wide as they are', () => {
    const place = placeSide(ringFrame, layout, counts, 'towards', narrowWords)

    if (place.at !== 'under') {
      throw new Error(`the words stand ${place.at}`)
    }

    const { under } = fanExtent(layout, counts, 'towards', place.out, place.out + narrowWords.wide)

    expect(place.down).toBeGreaterThan(under)
  })

  test('the side away from the enemy can stand over its pieces, the title has its own line', () => {
    const longUnder: RingCount[] = [
      { way: 'up-out', total: 7 },
      { way: 'down-out', total: 12 },
    ]

    expect(placeIn(longUnder, 'away').at).toBe('under')
    expect(placeSide(ringFrame, layoutOf(ringFrame, longUnder, true), longUnder, 'away', narrowWords).at).toBe('over')
  })
})

describe('how far the pieces of a side go', () => {
  const counts: RingCount[] = [
    { way: 'out', total: 9 },
    { way: 'in', total: 1 },
  ]

  const layout = layoutOf(ringFrame, counts, false)

  test('outward as far as its longest piece, whatever the other side has', () => {
    expect(fanExtent(layout, counts, 'away', 0, 400).reach).toBeCloseTo(ringFrame.outerRadius)
    expect(fanExtent(layout, counts, 'towards', 0, 400).reach).toBeLessThan(ringFrame.outerRadius / 2)
  })

  test('over and under the middle only where it is asked', () => {
    const whole = fanExtent(layout, counts, 'away', 0, 400)
    const past = fanExtent(layout, counts, 'away', ringFrame.outerRadius + 1, 400)

    expect(whole.over).toBeGreaterThan(50)
    expect(whole.under).toBeCloseTo(whole.over, 0)
    expect(past).toMatchObject({ over: 0, under: 0 })
  })
})
