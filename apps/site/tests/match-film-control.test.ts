import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test'
import type { FilmControl, Shown } from '../src/components/match/page/overview/film-control'
import { createFilmControl } from '../src/components/match/page/overview/film-control'
import type { FilmSpot } from '../src/components/match/page/overview/film-place'
import { isHeadingFor, placeFilm } from '../src/components/match/page/overview/film-place'

const film = { left: 0, top: 400, right: 600, bottom: 800 }
const mark = {} as HTMLElement
const stocks: Shown = { slot: 1, topic: 'stocks', at: 0, mark, by: 'pointer' }
const taken: Shown = { slot: 1, topic: 'taken', at: 0, mark, by: 'pointer' }

let changes: Array<string | null>
let control: FilmControl

const openStocks = () => {
  control.enter(stocks)
  jest.advanceTimersByTime(90)
}

const headForFilm = () => {
  control.moved({ x: 300, y: 200 })
  control.moved({ x: 300, y: 220 })
}

beforeEach(() => {
  jest.useFakeTimers()
  changes = []

  control = createFilmControl(
    (shown) => changes.push(shown?.topic ?? null),
    () => film as DOMRect,
  )
})

afterEach(() => {
  jest.useRealTimers()
})

describe('when the film opens and goes', () => {
  test('stays shut for a pointer that only passes', () => {
    control.enter(stocks)
    jest.advanceTimersByTime(60)
    control.leave()
    jest.runAllTimers()

    expect(changes).toEqual([])
  })

  test('opens for a pointer that stays, and closes a moment after it left', () => {
    openStocks()
    control.leave()
    jest.advanceTimersByTime(179)
    expect(changes).toEqual(['stocks'])

    jest.advanceTimersByTime(1)
    expect(changes).toEqual(['stocks', null])
  })

  test('follows the pointer to the next part at once', () => {
    openStocks()
    control.leave()
    control.enter(taken)

    expect(changes).toEqual(['stocks', 'taken'])
  })

  test('keeps still for a part crossed on the way into the film', () => {
    openStocks()
    headForFilm()
    control.enter(taken)
    jest.advanceTimersByTime(60)
    control.hold()
    jest.runAllTimers()

    expect(changes).toEqual(['stocks'])
  })

  test('takes the part the pointer rests on', () => {
    openStocks()
    headForFilm()
    control.enter(taken)
    jest.advanceTimersByTime(110)

    expect(changes).toEqual(['stocks', 'taken'])
  })

  test('takes the part at once when the pointer turns away from the film', () => {
    openStocks()
    headForFilm()
    control.enter(taken)
    control.moved({ x: 320, y: 220 })

    expect(changes).toEqual(['stocks', 'taken'])
  })

  test('stays after a tap until the same part is tapped again', () => {
    control.toggle({ ...stocks, by: 'tap' })
    control.leave()
    jest.runAllTimers()
    expect(changes).toEqual(['stocks'])

    control.toggle({ ...stocks, by: 'tap' })
    expect(changes).toEqual(['stocks', null])
  })

  test('goes when the page moves under it, unless the keyboard opened it', () => {
    openStocks()
    control.scrolled()
    expect(changes).toEqual(['stocks', null])

    control.toggle({ ...stocks, by: 'tap' })
    control.scrolled()
    expect(changes).toEqual(['stocks', null, 'stocks', null])

    control.enter({ ...taken, by: 'key' })
    jest.advanceTimersByTime(0)
    control.scrolled()
    expect(changes.at(-1)).toBe('taken')
  })
})

describe('where the film goes', () => {
  const spot: FilmSpot = {
    side: { left: 100, top: 100, right: 700, bottom: 400 },
    board: { left: 100, top: 100, right: 1320, bottom: 400 },
    panel: { left: 100, top: 100, right: 700, bottom: 240 },
  }

  const strip = { height: 80, hasPicture: true }

  test('stands under the board, as wide as the side', () => {
    expect(placeFilm(spot, strip, { width: 1440, height: 900 })).toEqual({
      left: 100,
      top: 410,
      width: 600,
      pictureHeight: 300,
    })
  })

  test('gives up height before its place in a low window', () => {
    const { top, pictureHeight } = placeFilm(spot, strip, { width: 1440, height: 720 })

    expect(top).toBe(410)
    expect(pictureHeight).toBe(222)
  })

  test('goes over a board with no room under it', () => {
    const low = 500
    const moved = (box: FilmSpot['side']) => ({ ...box, top: box.top + low, bottom: box.bottom + low })
    const lowSpot = { side: moved(spot.side), board: moved(spot.board), panel: moved(spot.panel) }
    const { top, pictureHeight } = placeFilm(lowSpot, strip, { width: 1440, height: 950 })

    expect(top + pictureHeight + strip.height).toBe(lowSpot.board.top - 10)
  })

  test('never leaves the window', () => {
    for (const height of [320, 480, 600, 900]) {
      const { top, left, width } = placeFilm(spot, strip, { width: 640, height })

      expect(top).toBeGreaterThanOrEqual(8)
      expect(left).toBeGreaterThanOrEqual(8)
      expect(left + width).toBeLessThanOrEqual(632)
    }
  })

  test('knows a pointer that is on its way to it', () => {
    expect(isHeadingFor(film, { x: 300, y: 200 }, { x: 300, y: 220 })).toBe(true)
    expect(isHeadingFor(film, { x: 300, y: 220 }, { x: 300, y: 200 })).toBe(false)
    expect(isHeadingFor(film, { x: 300, y: 200 }, { x: 400, y: 210 })).toBe(false)
  })
})
