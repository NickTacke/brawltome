import type { EsportsResult } from './esports-format'

type PartRule = { label: string; lowest: number; ink: string; restPercent: number; openPercent: number }

// its results are best first
export type FinishPart = { label: string; restColour: string; openColour: string; results: EsportsResult[] }

function mixed(ink: string, percent: number): string {
  return `color-mix(in oklab, var(--color-${ink}) ${percent}%, var(--color-ink))`
}

// a podium in its medal, and lower finishes fading away. an open one stands out from its neighbours, greys most of all
const rules: PartRule[] = [
  { label: '1st', lowest: 1, ink: 'gold', restPercent: 85, openPercent: 100 },
  { label: '2nd', lowest: 2, ink: 'silver', restPercent: 85, openPercent: 100 },
  { label: '3rd', lowest: 3, ink: 'bronze', restPercent: 85, openPercent: 100 },
  { label: '4–8th', lowest: 8, ink: 'soft', restPercent: 45, openPercent: 80 },
  { label: '9–32nd', lowest: 32, ink: 'soft', restPercent: 30, openPercent: 80 },
  { label: '33rd+', lowest: Number.POSITIVE_INFINITY, ink: 'soft', restPercent: 18, openPercent: 80 },
]

// every result falls in one part, and a part nobody finished in is left out
export function finishParts(results: EsportsResult[]): FinishPart[] {
  return rules
    .map(({ label, lowest, ink, restPercent, openPercent }, index) => {
      const above = rules[index - 1]?.lowest ?? 0

      return {
        label,
        restColour: mixed(ink, restPercent),
        openColour: mixed(ink, openPercent),
        results: results.filter(({ placement }) => placement > above && placement <= lowest).toSorted(bestFirst),
      }
    })
    .filter((part) => part.results.length > 0)
}

// by place, and on the same place the bigger event first. the api scores that by event tier and venue
export function bestFirst(left: EsportsResult, right: EsportsResult): number {
  const importanceGap = (right.importance ?? 0) - (left.importance ?? 0)

  return left.placement - right.placement || importanceGap || right.startTime - left.startTime
}
