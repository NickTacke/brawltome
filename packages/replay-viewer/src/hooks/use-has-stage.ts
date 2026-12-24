import type { ViewerArt } from '@brawltome/replay-drawing'
import { useCallback, useSyncExternalStore } from 'react'

const neverChanges = () => () => {}

// whether what draws the match draws its level too. art that can't say is taken to: a partner's adapter draws its own
export function useHasStage(art: ViewerArt | null): boolean {
  const subscribe = useCallback((onChange: () => void) => art?.subscribe?.(onChange) ?? neverChanges(), [art])
  const hasStage = () => (art ? (art.hasStage?.() ?? true) : false)

  return useSyncExternalStore(subscribe, hasStage, () => false)
}
