import { describe, expect, test } from 'bun:test'
import { koPlacesOf } from '../src/components/match/page/timeline/ko-places'

const widthPx = 400
const facePx = 20

// what a browser makes of the places on a line this wide
function placesPx(shares: number[]): number[] {
  return koPlacesOf(shares).map((place) => {
    const terms = place
      .replaceAll('var(--face-step)', String(facePx))
      .replaceAll(/([\d.]+)%/g, `($1 * ${widthPx / 100})`)

    return new Function('min', 'max', `return ${terms}`)(Math.min, Math.max)
  })
}

describe('the faces on the seek line', () => {
  test('stand at the moment of their KO where there is room', () => {
    expect(placesPx([0.2, 0.5, 0.75])).toEqual([80, 200, 300])
  })

  test('move on by as much as the one before would cover them', () => {
    expect(placesPx([0.2, 0.21, 0.22, 0.6])).toEqual([80, 100, 120, 240])
  })

  test('move on for a row that was itself moved on', () => {
    expect(placesPx([0.2, 0.2, 0.2, 0.32])).toEqual([80, 100, 120, 140])
  })

  test('make room for the ones after them at the end of the line', () => {
    expect(placesPx([0.5, 0.98, 1])).toEqual([200, 370, 390])
  })
})
