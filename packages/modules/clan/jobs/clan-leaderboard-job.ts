import type { Database } from '@brawltome/foundation'
import type { AttemptOutcome, JobDefinition, JobTools, Lease, SourceAdmitter } from '@brawltome/queue'
import { defineJob, JobLeaseLostError } from '@brawltome/queue'
import { saveLeaderboard } from '../db/save-leaderboard'
import type { ClanLeaderboardEntry } from '../domain/guild-leaderboard'
import { parseGuildLeaderboardPage } from '../domain/guild-leaderboard'
import type { ClanLeaderboardPayload } from './clan-leaderboard-contracts'
import { clanLeaderboardContract } from './clan-leaderboard-contracts'
import { guildRetryDelaysMs, isRateLimited } from './weekly-snapshot-fetch'

// V1 lists 10 guilds a page, so this is the top 2,000. it takes about two minutes
export const clanLeaderboardPages = 200
export const clanLeaderboardIntervalMs = 3 * 60 * 60 * 1000

const pageDelayMs = 200

export type ClanLeaderboardSource = {
  getGuildLeaderboardV1(page: number, options: { caller: 'background' }): Promise<unknown | null>
}

export type ClanLeaderboardLogger = {
  info(event: string, fields: Record<string, unknown>): void
  error(event: string, error: unknown, fields?: Record<string, unknown>): void
}

export type ClanLeaderboardJobDependencies = {
  database: Database
  // the Brawlhalla client, with every call going through this attempt's admission
  createAdmittedSource: (admitSource: SourceAdmitter) => ClanLeaderboardSource
  wait: (delayMs: number, signal: AbortSignal) => Promise<void>
  now: () => Date
  logger: ClanLeaderboardLogger
}

type BoardRead = {
  source: ClanLeaderboardSource
  wait: ClanLeaderboardJobDependencies['wait']
  signal: AbortSignal
}

async function waitWhileLeased({ wait, signal }: BoardRead, delayMs: number): Promise<void> {
  await wait(delayMs, signal)

  if (signal.aborted) {
    throw new JobLeaseLostError()
  }
}

async function readPageOnce(read: BoardRead, page: number): Promise<ClanLeaderboardEntry[]> {
  const payload = await read.source.getGuildLeaderboardV1(page, { caller: 'background' })

  if (payload === null) {
    throw new Error('ambiguous guild leaderboard 404')
  }

  return parseGuildLeaderboardPage(payload)
}

// V1's guild pages drop out for up to half a minute, which is worth waiting out. a rate limit isn't: the next run is
// soon enough
async function readPage(read: BoardRead, page: number): Promise<ClanLeaderboardEntry[]> {
  for (const delayMs of guildRetryDelaysMs) {
    try {
      return await readPageOnce(read, page)
    } catch (error) {
      if (isRateLimited(error)) {
        throw error
      }
    }

    await waitWhileLeased(read, delayMs)
  }

  return readPageOnce(read, page)
}

// a guild that changes places while the pages are read can be on two of them; the later one counts
async function readBoard(read: BoardRead): Promise<ClanLeaderboardEntry[]> {
  const entries = new Map<number, ClanLeaderboardEntry>()

  for (let page = 1; page <= clanLeaderboardPages; page += 1) {
    if (page > 1) {
      await waitWhileLeased(read, pageDelayMs)
    }

    for (const entry of await readPage(read, page)) {
      entries.set(entry.clanId, entry)
    }
  }

  return [...entries.values()]
}

async function collectBoard(dependencies: ClanLeaderboardJobDependencies, read: BoardRead): Promise<void> {
  const { database, now, logger } = dependencies
  const entries = await readBoard(read)
  const collectedOn = now().toISOString().slice(0, 10)

  await saveLeaderboard(database, { collectedOn, entries })
  logger.info('clan.leaderboard.collected', { collectedOn, guilds: entries.length })
}

// only a complete board is saved. one that can't be read leaves the last one standing and waits for the next run, so
// an outage of V1 neither spends attempts nor pauses V1 for its other callers
async function runClanLeaderboard(
  dependencies: ClanLeaderboardJobDependencies,
  lease: Lease<ClanLeaderboardPayload>,
  tools: JobTools,
): Promise<AttemptOutcome> {
  const { createAdmittedSource, wait, logger } = dependencies
  const source = createAdmittedSource(tools.createSourceAdmitter(`clan-leaderboard:${lease.leaseToken}`))

  try {
    await collectBoard(dependencies, { source, wait, signal: tools.signal })
  } catch (error) {
    if (error instanceof JobLeaseLostError) {
      throw error
    }

    logger.error('clan.leaderboard.failed', error)
  }

  return (await tools.queue.complete(lease)) === 'lease-lost' ? 'lease_lost' : 'succeeded'
}

export function createClanLeaderboardJob(
  dependencies: ClanLeaderboardJobDependencies,
): JobDefinition<ClanLeaderboardPayload> {
  return defineJob<ClanLeaderboardPayload>({
    ...clanLeaderboardContract,
    failureCode: 'clan_leaderboard_failed',
    run: (lease, tools) => runClanLeaderboard(dependencies, lease, tools),
  })
}
