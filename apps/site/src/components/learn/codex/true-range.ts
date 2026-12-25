// the damages the list's bars go up to, in percent
export const mostDamage = 150

export type TrueRange = { from: number; to: number }

// null for a combo without a damage it was found true at
export function trueRangeOf(trueAt: number[]): TrueRange | null {
  return trueAt.length > 0 ? { from: Math.min(...trueAt), to: Math.max(...trueAt) } : null
}

const share = (damage: number) => `${(Math.min(damage, mostDamage) / mostDamage) * 100}%`

// where the filled part of a bar is
export function barOf({ from, to }: TrueRange): { left: string; width: string } {
  return { left: share(from), width: share(to - from) }
}
