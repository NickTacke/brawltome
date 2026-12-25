// a moment of a match in its address: `?t=83.46`, in seconds. to a hundredth, as a hit is over in a few of them

// undefined for anything that isn't a time, so the address is read as one without it
export function parseMoment(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

// null for the start of the match, and for a time after its end
export function momentMsOf(seconds: number | undefined, durationMs: number): number | null {
  const timeMs = (seconds ?? 0) * 1000

  return timeMs > 0 && timeMs < durationMs ? timeMs : null
}

export function momentAddress(origin: string, matchId: string, timeMs: number): string {
  const seconds = Math.round(timeMs / 10) / 100

  return `${origin}/match/${matchId}${seconds > 0 ? `?t=${seconds}` : ''}`
}
