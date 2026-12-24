import type { ChartPoint } from '../rating-seasons'
import type { ChartPart } from './chart-parts'
import { partsOf } from './chart-parts'

export type ChartWidth = 'wide' | 'medium' | 'narrow' | 'phone'

type WidthRules = {
  name: ChartWidth
  fromRem: number
  labelsClassName: string
}

// the narrower the graph the more days go together, so the words under them never touch
export const chartWidths: WidthRules[] = [
  { name: 'wide', fromRem: 50, labelsClassName: '@max-[50rem]:hidden' },
  { name: 'medium', fromRem: 30, labelsClassName: 'hidden @max-[50rem]:block @max-[30rem]:hidden' },
  { name: 'narrow', fromRem: 22, labelsClassName: 'hidden @max-[30rem]:block @max-[22rem]:hidden' },
  { name: 'phone', fromRem: 0, labelsClassName: 'hidden @max-[22rem]:block' },
]

export type PartsByWidth = Record<ChartWidth, ChartPart[]>

export function widthAt(rem: number): ChartWidth {
  return chartWidths.find(({ fromRem }) => rem >= fromRem)?.name ?? 'phone'
}

// what the words under a part need, as a share of the narrowest graph of each width
export function partsByWidth(points: ChartPoint[]): PartsByWidth {
  return {
    wide: partsOf(points, 0.09),
    medium: partsOf(points, 0.15),
    narrow: partsOf(points, 0.2),
    phone: partsOf(points, 0.29),
  }
}

type PartSpan = Pick<ChartPart, 'key' | 'end'>

// newer readings make other parts of the same line, and the last one then goes on for longer
export function partLike(parts: PartsByWidth, { key, end }: PartSpan): ChartPart | null {
  const candidates = Object.values(parts)
    .flat()
    .filter((part) => part.key === key)

  return candidates.find((part) => part.end === end) ?? candidates[0] ?? null
}
