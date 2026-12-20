import type { FailureDecision } from '@brawltome/queue'
import { failureDetails, SourceAdmissionLimitedError } from '@brawltome/queue'
import {
  BrawltoolsHttpError,
  BrawltoolsNetworkError,
  BrawltoolsRateLimitError,
  BrawltoolsResponseError,
} from '../source/brawltools-client'

// a Retry-After of hours would stall every esports job that long; ten minutes is the most the worker waits on one
const maxRateLimitPauseSeconds = 10 * 60

// a 429 from Brawltools, or our own budget for it is spent
export function isBrawltoolsRateLimited(error: unknown): boolean {
  return error instanceof BrawltoolsRateLimitError || error instanceof SourceAdmissionLimitedError
}

export function isBrawltoolsUnavailable(error: unknown): boolean {
  if (error instanceof BrawltoolsNetworkError) {
    return true
  }

  return error instanceof BrawltoolsHttpError && error.status >= 500
}

// a 4xx other than 429
export function isBrawltoolsRejected(error: unknown): boolean {
  if (error instanceof BrawltoolsRateLimitError) {
    return false
  }

  return error instanceof BrawltoolsHttpError && error.status >= 400 && error.status < 500
}

// an answer a retry would get again: a 4xx other than 429, or a 200 in a shape the jobs can't read
export function isBrawltoolsAnswerFinal(error: unknown): boolean {
  return isBrawltoolsRejected(error) || error instanceof BrawltoolsResponseError
}

// a 429 pauses the brawltools source, so the other esports jobs wait too, and puts this job back without spending
// an attempt; every other failure is left to the queue
export async function decideBrawltoolsFailure(error: unknown): Promise<FailureDecision | null> {
  if (!(error instanceof BrawltoolsRateLimitError)) {
    return null
  }

  const seconds = Math.min(error.retryAfterSeconds, maxRateLimitPauseSeconds)

  return {
    action: 'defer',
    failure: failureDetails(error, 'source_rate_limited'),
    delayMs: seconds * 1_000,
    category: 'source_rate_limited',
    pauseSource: { domain: 'brawltools', seconds },
  }
}
