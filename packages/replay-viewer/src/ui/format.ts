// m:ss.cc from the match's first step
export function formatClock(ms: number): string {
  const centiseconds = Math.max(0, Math.floor(ms / 10))
  const minutes = Math.floor(centiseconds / 6000)
  const seconds = Math.floor(centiseconds / 100) % 60
  const fraction = centiseconds % 100

  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(fraction).padStart(2, '0')}`
}

// 7 s, and from a minute on 3:31
export function formatLength(ms: number): string {
  return ms < 59_500 ? `${Math.round(ms / 1000)} s` : formatDuration(ms)
}

// m:ss, for a match's length
export function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))

  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
