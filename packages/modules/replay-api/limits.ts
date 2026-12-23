// how many files a site we invite may send a day unless the command names another number
export const DEFAULT_DAILY_PARSE_LIMIT = 500

// what an account's keys may send a day together, and a public site's unless the command names another number
export const DEFAULT_PUBLIC_DAILY_PARSE_LIMIT = 100

// all public keys together. raise these with what the replay server and the storage bill can carry
export const PUBLIC_DAILY_PARSE_TOTAL = 8000
export const PUBLIC_DAILY_ART_TOTAL = 5000

// a client may have this many files waiting on their parse; more wait until some are done
export const MAX_PENDING_PARSES = 50
// files sent this recently count towards the pending cap; a parse settles long before
export const PENDING_WINDOW_DAYS = 7

// when a client's daily limit starts over
export function secondsUntilUtcMidnight(now: Date): number {
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)

  return Math.ceil((midnight - now.getTime()) / 1000)
}
