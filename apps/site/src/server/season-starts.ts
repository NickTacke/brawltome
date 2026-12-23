import '@tanstack/react-start/server-only'
import type { SeasonStartContract } from '@brawltome/contracts'
import { seasonStartsSchema } from '@brawltome/contracts'
import { readApi } from './api'
import { optionalRead, readOptional } from './optional-read'

// without them a page only misses its season charts
export function readSeasonStarts(): Promise<SeasonStartContract[]> {
  return readOptional(() => readApi('/seasons', seasonStartsSchema, 'load season starts', optionalRead), [])
}
