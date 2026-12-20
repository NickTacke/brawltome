import { logFailure } from './telemetry'

// a short limit, so a slow optional read can't double how long the visitor waits for numbers that only decorate the page
export const optionalRead = { timeoutMs: 3_000 }

// these numbers only decorate the page, so it is still worth showing without them
export async function readOptional<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read()
  } catch (error) {
    logFailure('site.optional_read.failed', error)

    return fallback
  }
}
