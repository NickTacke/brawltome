import type { SourceAdmitter } from '@brawltome/queue'
import { classifySourceFailure } from '../domain/source-failure'

// thrown when admission itself fails, which is the queue's database and not V1, so the normal retry rules take it
export class ClanSourceAdmissionFailed extends Error {
  constructor(cause: unknown) {
    const causeMessage = cause instanceof Error ? cause.message : 'unknown admission failure'

    super(`clan source admission failed: ${causeMessage}`, { cause })
  }
}

// a 429 or an admission limit means the whole source needs a rest, so the run waits instead of this guild retrying
export function isRateLimited(error: unknown): boolean {
  return classifySourceFailure(error).isRetryable
}

// so a failed admission isn't taken for V1 failing the call; a rate limit stays as it is
export function markAdmissionFailures(admitSource: SourceAdmitter): SourceAdmitter {
  return async (domain) => {
    try {
      await admitSource(domain)
    } catch (error) {
      if (isRateLimited(error)) {
        throw error
      }

      throw new ClanSourceAdmissionFailed(error)
    }
  }
}
