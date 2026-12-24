import { useState } from 'react'
import type { EsportsMode, EsportsResult } from './esports-format'

const esportsModes: EsportsMode[] = ['1v1', '2v2']
// with fewer events a bar says less than the results themselves
const fewestForBar = 12

function resultsOf(results: EsportsResult[], mode: EsportsMode): EsportsResult[] {
  return results.filter((result) => result.mode === mode)
}

// too few for a bar in either mode, and both share one list without a mode or a filter
export function useShownResults(results: EsportsResult[]) {
  const [pickedMode, setPickedMode] = useState<EsportsMode | null>(null)
  const [isOfficialOnly, setIsOfficialOnly] = useState(false)
  const modes = esportsModes.filter((mode) => resultsOf(results, mode).length > 0)
  const firstWithBar = modes.find((mode) => resultsOf(results, mode).length >= fewestForBar)
  const mode = firstWithBar ? (pickedMode ?? firstWithBar) : null
  const inMode = mode ? resultsOf(results, mode) : results
  const official = inMode.filter(({ isOfficial }) => isOfficial)
  const hasOfficialFilter = mode !== null && official.length > 0 && official.length < inMode.length
  const shown = hasOfficialFilter && isOfficialOnly ? official : inMode

  return {
    modes,
    mode,
    setPickedMode,
    hasOfficialFilter,
    isOfficialOnly,
    setIsOfficialOnly,
    shown,
    // goes by all events of the mode, so the filter never swaps the bar for a list
    hasBar: inMode.length >= fewestForBar,
  }
}
