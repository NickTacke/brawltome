// the header holds seconds or a date; a missing, unreadable or past one gives the fallback
export function readRetryAfterSeconds(headers: Headers, fallbackSeconds: number): number {
  const value = headers.get('retry-after') ?? ''
  const seconds = Number.parseInt(value, 10)

  if (Number.isFinite(seconds) && seconds > 0) {
    return seconds
  }

  const waitMs = Date.parse(value) - Date.now()

  if (waitMs > 0) {
    return Math.ceil(waitMs / 1_000)
  }

  return fallbackSeconds
}
