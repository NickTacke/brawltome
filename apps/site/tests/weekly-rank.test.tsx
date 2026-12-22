import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { placeDigits } from '../src/components/guilds/rank-digits'
import { WeeklyRank } from '../src/components/guilds/WeeklyRank'

describe('the rank in the wreath', () => {
  test('draws every digit in order, and says the number to a screen reader', () => {
    const [three, seven, zero] = [3, 7, 0].map((digit) => placeDigits(digit, 0)[0]?.path)

    const html = renderToStaticMarkup(<WeeklyRank rank={370} />)
    const drawn = [...html.matchAll(/<path d="([^"]+)" transform/g)].map((match) => match[1])

    expect(drawn).toEqual([three, seven, zero])
    expect(html).toContain('<span class="sr-only">370</span>')
  })

  test('puts the digits side by side on one line', () => {
    const html = renderToStaticMarkup(<WeeklyRank rank={370} />)
    const places = [...html.matchAll(/translate\(([^)]+)\)/g)].map((match) => match[1])

    expect(places).toEqual(['22.49 41', '45.10 41', '68.88 41'])
  })

  test('every digit has its own shape', () => {
    const shapes = Array.from({ length: 10 }, (_, digit) => placeDigits(digit, 0)[0]?.path)

    expect(shapes).not.toContain(undefined)
    expect(new Set(shapes).size).toBe(10)
  })

  test('centres the number, whatever its digits', () => {
    const [left, right] = placeDigits(44, 60)

    expect(right?.left).toBe(60)
    expect(60 - (left?.left ?? 0)).toBeCloseTo(27.64)
  })
})
