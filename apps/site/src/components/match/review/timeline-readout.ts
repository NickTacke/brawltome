import type { Stock } from '@brawltome/contracts'
import { formatDamage } from '../match-format'

// snapped to the start of the game step it falls in, so the readout never mixes two steps
export function pointerTimeMs(share: number, durationMs: number, stepMs: number): number {
  const timeMs = Math.min(Math.max(share, 0), 1) * durationMs

  return Math.floor(timeMs / stepMs) * stepMs
}

// a life ends on the step the player goes out, which is no longer part of it; the last life lasts to the match's end
function isInLife(stock: Stock, timeMs: number): boolean {
  if (timeMs < stock.startMs) {
    return false
  }

  return stock.isKo ? timeMs < stock.endMs : timeMs <= stock.endMs
}

// null while out of play
export function damageAt(stocks: Stock[], timeMs: number): number | null {
  const stock = stocks.find((entry) => isInLife(entry, timeMs))

  if (!stock) {
    return null
  }

  return stock.tape.findLast(([atMs]) => atMs <= timeMs)?.[1] ?? 0
}

export function damageText(stocks: Stock[], timeMs: number): string {
  const damage = damageAt(stocks, timeMs)

  return damage === null ? '–' : formatDamage(damage)
}
