import type { leaderboardPageInputSchema } from '@brawltome/contracts'
import type { z } from 'zod'
import type { FilterOption } from '../FilterSelect'
import { regionOptions } from '../regions'

type BoardQuery = z.infer<typeof leaderboardPageInputSchema>

export type BoardMode = BoardQuery['mode']
export type BoardRegion = BoardQuery['region']

export const bracketOptions: Array<FilterOption<BoardMode>> = [
  { value: '1v1', label: '1v1' },
  { value: '2v2', label: '2v2' },
  { value: 'solo2v2', label: 'Solo 2v2' },
  { value: '3v3', label: '3v3' },
]

export const defaultMode: BoardMode = '1v1'
export const defaultRegion: BoardRegion = 'all'

// checked against the contract in the tests, the contract's schemas stay out of the browser bundle
function isOption<Value extends string>(options: ReadonlyArray<FilterOption<Value>>, value: unknown): value is Value {
  return options.some((option) => option.value === value)
}

export function parseMode(value: unknown): BoardMode {
  return isOption(bracketOptions, value) ? value : defaultMode
}

export function parseRegion(value: unknown): BoardRegion | undefined {
  return isOption(regionOptions, value) ? value : undefined
}

export type BoardSearch = { mode?: BoardMode; region?: BoardRegion }

// both stay out of the address until picked, so a bare address shows the remembered region
export function parseBoardSearch(search: Record<string, unknown>): BoardSearch {
  const mode = search.mode === undefined ? undefined : parseMode(search.mode)

  return { mode: mode === defaultMode ? undefined : mode, region: parseRegion(search.region) }
}
