import { SourceAdmissionFailedError, sourceRetryAfterMs } from '../domain/job-errors'
import type { SourceAdmitter } from './job-definition'

// for a job that goes on when a source call fails, so it can tell a failed admission from that. a rate limit stays as
// it is
export function markAdmissionFailures(admitSource: SourceAdmitter): SourceAdmitter {
  return async (domain) => {
    try {
      await admitSource(domain)
    } catch (error) {
      if (sourceRetryAfterMs(error) !== null) {
        throw error
      }

      throw new SourceAdmissionFailedError(domain, error)
    }
  }
}
