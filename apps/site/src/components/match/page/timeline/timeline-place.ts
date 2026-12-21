export function shareOf(timeMs: number, durationMs: number): number {
  return Math.min(Math.max(timeMs / Math.max(durationMs, 1), 0), 1)
}

// where the slider's keys take the clock; nothing for a key it leaves alone
export function timeAfterKey(key: string, timeMs: number, durationMs: number): number | null {
  const moves: Record<string, number> = {
    ArrowLeft: timeMs - 1000,
    ArrowDown: timeMs - 1000,
    ArrowRight: timeMs + 1000,
    ArrowUp: timeMs + 1000,
    PageDown: timeMs - 10_000,
    PageUp: timeMs + 10_000,
    Home: 0,
    End: durationMs,
  }

  const moved = moves[key]

  return moved === undefined ? null : Math.min(Math.max(moved, 0), durationMs)
}
