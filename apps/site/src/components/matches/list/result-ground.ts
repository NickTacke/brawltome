import type { RowResult } from './match-row-model'
import { isLoss, isWin } from './outcome'

export const winGround = 'bg-[color-mix(in_oklab,var(--color-record-win)_24%,var(--color-ink))]'
// the site's red is too dark to read on a red ground, so the score in it is a step lighter
export const lossGround =
  'bg-[color-mix(in_oklab,var(--color-red-400)_26%,var(--color-ink))] [--color-record-loss:var(--color-red-300)]'

// solid, so a score in it reads the same on any map's picture
export function resultGround(result: RowResult | null): string {
  if (isWin(result)) {
    return winGround
  }

  if (isLoss(result)) {
    return lossGround
  }

  return 'bg-raised'
}
