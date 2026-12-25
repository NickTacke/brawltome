import { isSourceRecord } from './source-values'

export type SourceFailure = {
  outcome: 'admission-limited' | 'source-rate-limited' | 'ambiguous-failure'
  // the caller rethrows these, so the operation retries after the wait the error names
  isRetryable: boolean
}

export function classifySourceFailure(error: unknown): SourceFailure {
  if (isSourceRecord(error) && Number.isFinite(error.retryAfterSeconds)) {
    return { outcome: 'admission-limited', isRetryable: true }
  }

  if (isSourceRecord(error) && Number.isFinite(error.retryAfterMs)) {
    return { outcome: 'source-rate-limited', isRetryable: true }
  }

  return { outcome: 'ambiguous-failure', isRetryable: false }
}

// a 429 or an admission limit means the whole source needs a rest, so the run waits instead of this guild retrying
export function isRateLimited(error: unknown): boolean {
  return classifySourceFailure(error).isRetryable
}
