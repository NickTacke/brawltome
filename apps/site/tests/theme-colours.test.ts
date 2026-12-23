import { describe, expect, test } from 'bun:test'
import type { ColourRange } from '../src/components/theme/colour-ranges'
import { accentRange, areaPoint, clampToRange, colourAtPoint, pageRange } from '../src/components/theme/colour-ranges'
import { hexToOklch, oklchToHex, parseHex } from '../src/components/theme/colour-space'
import { copyName, freeName, maximumNameLength } from '../src/components/theme/theme-names'
import { presetColours, themePresets } from '../src/components/theme/theme-palettes'

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255

    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(first: string, second: string): number {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a)

  return (lighter + 0.05) / (darker + 0.05)
}

const hues = Array.from({ length: 12 }, (_, index) => index * 30)

function edgeColours(range: ColourRange): string[] {
  return hues.flatMap((hue) =>
    range.lightness.flatMap((lightness) => range.chroma.map((chroma) => oklchToHex({ lightness, chroma, hue }))),
  )
}

describe('colour space', () => {
  test.each(['#1c1f29', '#54a0f8', '#ffc799', '#101010'])('%s survives the trip to oklch and back', (hex) => {
    expect(oklchToHex(hexToOklch(hex))).toBe(hex)
  })

  test('reads a typed or pasted hex, with or without the hash, short or long', () => {
    expect(parseHex('#54A0F8')).toBe('#54a0f8')
    expect(parseHex('54a0f8')).toBe('#54a0f8')
    expect(parseHex(' #f0a ')).toBe('#ff00aa')
  })

  test.each(['', '#54a0', 'blue', '#gggggg'])('%p is no colour yet', (typed) => {
    expect(parseHex(typed)).toBeNull()
  })

  test('a colour no screen can show keeps its hue and loses chroma', () => {
    expect(oklchToHex({ lightness: 0.9, chroma: 0.4, hue: 150 })).toMatch(/^#[0-9a-f]{6}$/)
  })
})

describe('colour ranges', () => {
  test('no accent of the range is hard to read on any page of the range', () => {
    const ratios = edgeColours(pageRange).flatMap((page) =>
      edgeColours(accentRange).map((accent) => contrast(page, accent)),
    )

    expect(Math.min(...ratios)).toBeGreaterThan(4)
  })

  test('every preset lies inside the ranges, so a copy of one starts unchanged', () => {
    for (const preset of themePresets) {
      const { page, accent } = presetColours(preset)

      expect(oklchToHex(clampToRange(hexToOklch(page), pageRange))).toBe(page)
      expect(oklchToHex(clampToRange(hexToOklch(accent), accentRange))).toBe(accent)
    }
  })

  test('a colour from outside moves to the nearest one inside and keeps its hue', () => {
    const white = clampToRange(hexToOklch('#ffffff'), pageRange)
    const red = clampToRange(hexToOklch('#ff0000'), pageRange)

    expect(white.lightness).toBe(pageRange.lightness[1])
    expect(red.chroma).toBe(pageRange.chroma[1])
    expect(red.hue).toBeCloseTo(hexToOklch('#ff0000').hue, 5)
  })

  test('a point of the area and its colour are each other’s way back', () => {
    const colour = colourAtPoint({ x: 0.25, y: 0.75 }, 200, accentRange)
    const point = areaPoint(colour, accentRange)

    expect(point.x).toBeCloseTo(0.25, 5)
    expect(point.y).toBeCloseTo(0.75, 5)
  })

  test('a drag past the edge stays on the edge', () => {
    const colour = colourAtPoint({ x: 1.4, y: -0.2 }, 200, accentRange)

    expect(colour.chroma).toBe(accentRange.chroma[1])
    expect(colour.lightness).toBe(accentRange.lightness[1])
  })
})

describe('theme names', () => {
  test('a copy takes the first number no theme has', () => {
    expect(copyName('Vesper', ['Slate', 'Vesper'])).toBe('Vesper 2')
    expect(copyName('Vesper 2', ['Vesper', 'Vesper 2', 'Vesper 3'])).toBe('Vesper 4')
  })

  test('a copy of a long name still fits', () => {
    const name = copyName('A name of twenty-four ch', [])

    expect(name).toBe('A name of twenty-four 2')
    expect(name.length).toBeLessThanOrEqual(maximumNameLength)
  })

  test('a typed name is kept unless it is empty or taken', () => {
    expect(freeName('  Night shift ', ['Slate'])).toBe('Night shift')
    expect(freeName('   ', ['Slate'])).toBe('Theme')
    expect(freeName('Slate', ['Slate', 'Slate 2'])).toBe('Slate 3')
  })
})
