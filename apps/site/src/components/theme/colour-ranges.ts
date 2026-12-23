import type { Oklch } from './colour-space'

// the part of all colours one of a theme's two picks may come from
export type ColourRange = { lightness: [number, number]; chroma: [number, number] }

// the site's hovers and stripes are built for a dark page, and its text for a page without much colour
export const pageRange: ColourRange = { lightness: [0.13, 0.3], chroma: [0, 0.06] }

// light enough to read on the lightest page there is to pick, so no pair of picks is unreadable
export const accentRange: ColourRange = { lightness: [0.68, 0.93], chroma: [0.03, 0.22] }

function clamp(value: number, [low, high]: [number, number]): number {
  return Math.min(high, Math.max(low, value))
}

// a typed or stored colour from outside the range moves to its nearest colour inside, keeping its hue
export function clampToRange(colour: Oklch, range: ColourRange): Oklch {
  return {
    lightness: clamp(colour.lightness, range.lightness),
    chroma: clamp(colour.chroma, range.chroma),
    hue: colour.hue,
  }
}

function share(value: number, [low, high]: [number, number]): number {
  return (value - low) / (high - low)
}

function valueAt(part: number, [low, high]: [number, number]): number {
  return low + clamp(part, [0, 1]) * (high - low)
}

// where a colour sits in the picking area, as shares of its width and height. the lightest row is on top
export function areaPoint(colour: Oklch, range: ColourRange): { x: number; y: number } {
  return { x: share(colour.chroma, range.chroma), y: 1 - share(colour.lightness, range.lightness) }
}

export function colourAtPoint(point: { x: number; y: number }, hue: number, range: ColourRange): Oklch {
  return { lightness: valueAt(1 - point.y, range.lightness), chroma: valueAt(point.x, range.chroma), hue }
}
