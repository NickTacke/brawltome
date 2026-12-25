import type { ApiClient } from '../lib/api'

export const DEFAULT_POLL_LIMIT = 4
export const DEFAULT_REQUEST_TIMEOUT_MS = 10_000
export const INTERACTION_WORK_BUDGET_MS = 14 * 60 * 1_000

export interface LookupCommandDependencies {
  client?: ApiClient
  wait?: (milliseconds: number) => Promise<void>
  now?: () => number
  pollLimit?: number
  requestTimeoutMs?: number
  workBudgetMs?: number
}

export function dropExpired(cache: Map<string, { timestamp: number }>, maxAgeMs: number): void {
  const now = Date.now()

  for (const [key, value] of cache.entries()) {
    if (now - value.timestamp > maxAgeMs) {
      cache.delete(key)
    }
  }
}
