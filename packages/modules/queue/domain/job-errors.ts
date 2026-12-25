import type { OperationFailure } from '../model'

// the sources the worker can pause; matches request-admission, which this module may not depend on
export type SourceDomain = 'brawlhalla-v0' | 'brawlhalla-v1' | 'brawltools'

export class SourceAdmissionLimitedError extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super('Source admission is rate limited')
  }
}

// admission itself failed, which is our database, so it says nothing about the source or what was asked of it
export class SourceAdmissionFailedError extends Error {
  constructor(domain: SourceDomain, cause: unknown) {
    const causeMessage = cause instanceof Error ? cause.message : 'unknown admission failure'

    super(`source admission for ${domain} failed: ${causeMessage}`, { cause })
  }
}

export class JobLeaseLostError extends Error {}

// Brawlhalla answers 502, 503 and 504 during maintenance and outages, so the attempt waits for the source instead
// of spending its retries in seconds and dead-lettering
export function unavailableSourceDomain(error: unknown): SourceDomain | null {
  for (let current = error, depth = 0; current && depth < 5; depth++) {
    if (
      typeof current === 'object' &&
      'status' in current &&
      (current.status === 502 || current.status === 503 || current.status === 504) &&
      'domain' in current &&
      (current.domain === 'brawlhalla-v0' || current.domain === 'brawlhalla-v1')
    ) {
      return current.domain
    }

    current = typeof current === 'object' && 'cause' in current ? current.cause : undefined
  }

  return null
}

export function sourceRetryAfterMs(error: unknown): number | null {
  if (error instanceof SourceAdmissionLimitedError) {
    return error.retryAfterSeconds * 1_000
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'retryAfterMs' in error &&
    typeof error.retryAfterMs === 'number' &&
    Number.isFinite(error.retryAfterMs)
  ) {
    return Math.max(0, error.retryAfterMs)
  }

  return null
}

export function failureDetails(error: unknown, fallbackCode: string): OperationFailure {
  if (error && typeof error === 'object') {
    return {
      code: 'code' in error && typeof error.code === 'string' ? error.code : fallbackCode,
      message: 'message' in error && typeof error.message === 'string' ? error.message : 'Unknown operation failure',
      retryable: !('retryable' in error) || error.retryable !== false,
    }
  }

  return { code: fallbackCode, message: 'Unknown operation failure', retryable: true }
}
