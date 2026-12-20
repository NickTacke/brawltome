export function formatClock(timeMs: number): string {
  const totalSeconds = Math.round(timeMs / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function formatDamage(damage: number): string {
  return String(Math.round(damage))
}

export function formatShare(share: number | null): string {
  return share === null ? '–' : `${Math.round(share * 100)}%`
}

export function formatDecimal(value: number | null): string {
  return value === null ? '–' : value.toFixed(1)
}
