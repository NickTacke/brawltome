import type { RowResult } from './match-row-model'
import { isLoss, isWin } from './outcome'

// solid, so a score in it reads the same on any map's picture
export function resultGround(result: RowResult | null): string {
  if (isWin(result)) {
    return 'bg-[color-mix(in_oklab,var(--color-record-win)_24%,var(--color-ink))]'
  }

  if (isLoss(result)) {
    // the site's red is too dark to read on a red ground, so the score in it is a step lighter
    return 'bg-[color-mix(in_oklab,var(--color-red-400)_26%,var(--color-ink))] [--color-record-loss:var(--color-red-300)]'
  }

  return 'bg-raised'
}
