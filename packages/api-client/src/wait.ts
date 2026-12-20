import { BrawltomeApiError } from './errors'

export type WaitOptions = {
  /** time between two polls, 10 000 by default; after `RATE_LIMITED` it waits `retryAfterSeconds` when that's longer */
  intervalMs?: number
  /** gives up after this long, rejecting with a `TimeoutError` */
  timeoutMs?: number
  signal?: AbortSignal
}

const DEFAULT_INTERVAL_MS = 10_000

function combineSignals(options: WaitOptions): AbortSignal {
  const signals = [options.signal, options.timeoutMs === undefined ? undefined : AbortSignal.timeout(options.timeoutMs)]

  return AbortSignal.any(signals.filter((signal) => signal !== undefined))
}

function sleep(durationMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason)

      return
    }

    const onAbort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }

    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, durationMs)

    signal.addEventListener('abort', onAbort, { once: true })
  })
}

function isRateLimited(error: unknown): error is BrawltomeApiError {
  return error instanceof BrawltomeApiError && error.code === 'RATE_LIMITED'
}

// polls right away, then after each wait, until isFinished holds; any error but RATE_LIMITED ends the wait
export async function waitUntilFinished<T>(
  read: (signal: AbortSignal) => Promise<T>,
  isFinished: (value: T) => boolean,
  options: WaitOptions,
): Promise<T> {
  const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS
  const signal = combineSignals(options)

  for (;;) {
    signal.throwIfAborted()

    let waitMs = intervalMs

    try {
      const value = await read(signal)

      if (isFinished(value)) {
        return value
      }
    } catch (error) {
      // a fetch may fail its own way when cancelled; the caller asked for the abort reason or the TimeoutError
      signal.throwIfAborted()

      if (!isRateLimited(error)) {
        throw error
      }

      waitMs = Math.max(intervalMs, (error.retryAfterSeconds ?? 0) * 1000)
    }

    await sleep(waitMs, signal)
  }
}
