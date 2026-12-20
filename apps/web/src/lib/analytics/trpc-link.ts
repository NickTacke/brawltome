import type { AppRouter } from '@brawltome/contracts'
import { analyticsTrpcCode } from '@brawltome/telemetry/analytics-labels'
import type { TRPCLink } from '@trpc/client'
import { TRPCClientError } from '@trpc/client'
import { observable } from '@trpc/server/observable'
import { track } from './browser'

const knownCodes: readonly string[] = analyticsTrpcCode

function readCode(data: unknown): unknown {
  if (typeof data !== 'object' || data === null || !('code' in data)) {
    return undefined
  }

  return data.code
}

function readData(shape: unknown): unknown {
  if (typeof shape !== 'object' || shape === null || !('data' in shape)) {
    return undefined
  }

  return shape.data
}

export function trpcFailureEvent(
  path: string,
  error: unknown,
): { name: 'trpc.failed'; procedure: string; code: string } {
  let code = 'NETWORK'

  if (error instanceof TRPCClientError) {
    const raw = readCode(error.data) ?? readCode(readData(error.shape))

    code = typeof raw === 'string' ? (knownCodes.includes(raw) ? raw : 'OTHER') : 'NETWORK'
  } else if (!(error instanceof TypeError)) {
    code = 'OTHER'
  }

  return { name: 'trpc.failed', procedure: path, code }
}

export const analyticsLink: TRPCLink<AppRouter> = () => {
  return ({ op, next }) =>
    observable((observer) =>
      next(op).subscribe({
        next: (value) => observer.next(value),
        error: (err) => {
          try {
            track(trpcFailureEvent(op.path, err))
          } catch {
            // Tracking must never swallow the original error.
          } finally {
            observer.error(err)
          }
        },
        complete: () => observer.complete(),
      }),
    )
}
