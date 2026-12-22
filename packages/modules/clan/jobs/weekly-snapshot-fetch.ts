import type { SourceAdmitter } from '@brawltome/queue'
import { JobLeaseLostError } from '@brawltome/queue'
import { classifySourceFailure } from '../domain/source-failure'
import type { ClanSource } from './refresh-clan'
import { ClanWeeklySnapshotAdmissionFailed } from './weekly-snapshot-failure'

export type GuildStatsFetcher = {
  source: Pick<ClanSource, 'getGuildStatsV1'>
  waitBeforeRetry(delayMs: number, signal: AbortSignal): Promise<void>
  signal: AbortSignal
}

// null is a 404 that outlasted every retry; an error is a guild that failed every retry
export type GuildStatsFetch = { payload: unknown | null } | { error: unknown }

// V1's guild pages drop out for 10 to 30 seconds at a time and answer 404 or 500 for every guild meanwhile, so the
// waits together outlast that. each retry is a new call, so it goes through admission again
const guildRetryDelaysMs = [2_000, 10_000, 20_000] as const

// a 429 or an admission limit means the whole source needs a rest, so the run waits instead of this guild retrying
export function isRateLimited(error: unknown): boolean {
  return classifySourceFailure(error).isRetryable
}

// a rate limit, a failed admission or a lost lease is about the whole run rather than the guild being fetched
function isRunFailure(error: unknown): boolean {
  return (
    error instanceof JobLeaseLostError || error instanceof ClanWeeklySnapshotAdmissionFailed || isRateLimited(error)
  )
}

// so a failed admission isn't taken for V1 failing the guild; a rate limit stays as it is
export function markAdmissionFailures(admitSource: SourceAdmitter): SourceAdmitter {
  return async (domain) => {
    try {
      await admitSource(domain)
    } catch (error) {
      if (isRateLimited(error)) {
        throw error
      }

      throw new ClanWeeklySnapshotAdmissionFailed(error)
    }
  }
}

async function fetchOnce(fetcher: GuildStatsFetcher, clanId: number): Promise<GuildStatsFetch> {
  try {
    return { payload: await fetcher.source.getGuildStatsV1(clanId, { caller: 'background' }) }
  } catch (error) {
    if (isRunFailure(error)) {
      throw error
    }

    return { error }
  }
}

function hasAnswer(fetched: GuildStatsFetch): boolean {
  return 'payload' in fetched && fetched.payload !== null
}

// retries a failed call or a 404 in place and gives the last answer back; a run failure is thrown
export async function fetchGuildStats(fetcher: GuildStatsFetcher, clanId: number): Promise<GuildStatsFetch> {
  let fetched = await fetchOnce(fetcher, clanId)

  for (const delayMs of guildRetryDelaysMs) {
    if (hasAnswer(fetched)) {
      return fetched
    }

    await fetcher.waitBeforeRetry(delayMs, fetcher.signal)

    if (fetcher.signal.aborted) {
      throw new JobLeaseLostError()
    }

    fetched = await fetchOnce(fetcher, clanId)
  }

  return fetched
}
