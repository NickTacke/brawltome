import type { MostPlayedLegendsContract } from '@brawltome/contracts'
import { mostPlayedLegendsSchema } from '@brawltome/contracts'
import { readApi } from './api'
import { optionalRead, readOptional } from './optional-read'

export type MostPlayedLegend = NonNullable<MostPlayedLegendsContract>['legends'][number]

const shownLegendCount = 9

async function readMostPlayedLegends(): Promise<MostPlayedLegend[]> {
  const counts = await readApi(
    '/legends/most-played',
    mostPlayedLegendsSchema,
    'load most played legends',
    optionalRead,
  )

  return counts?.legends.slice(0, shownLegendCount) ?? []
}

// none on a failed read, so the section hides and Home still shows
export function loadMostPlayedLegends(): Promise<MostPlayedLegend[]> {
  return readOptional(readMostPlayedLegends, [])
}
