import type { Database } from '@brawltome/foundation'
import type { AttemptOutcome, JobDefinition, JobTools, Lease, SourceAdmitter } from '@brawltome/queue'
import { defineJob, JobLeaseLostError } from '@brawltome/queue'
import { readNewestLeaderboard, readNewestLeaderboardDay } from '../db/read-newest-leaderboard'
import { saveLeaderboard } from '../db/save-leaderboard'
import type { ClanLeaderboardEntry } from '../domain/guild-leaderboard'
import { parseGuildLeaderboardPage } from '../domain/guild-leaderboard'
import { addPreviousRanks } from '../domain/previous-ranks'
import type { ClanLeaderboardPayload } from './clan-leaderboard-contracts'
import { clanLeaderboardContract } from './clan-leaderboard-contracts'
import { ClanSourceAdmissionFailed, isRateLimited, markAdmissionFailures } from './source-admission'
import { guildRetryDelaysMs } from './weekly-snapshot-fetch'

// V1 lists 10 guilds a page, so this is the top 2,000. it takes about two minutes
export const clanLeaderboardPages = 200
export const clanLeaderboardIntervalMs = 3 * 60 * 60 * 1000

const pageDelayMs = 200

// a slow V1 gives up the maintenance slot after this long, five times what a board takes
export const clanLeaderboardLimitMs = 10 * 60 * 1000

const dayMs = 24 * 60 * 60 * 1000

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
  now: () => Date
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
      if (isRateLimited(error) || error instanceof ClanSourceAdmissionFailed) {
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
  const endsAtMs = read.now().getTime() + clanLeaderboardLimitMs

  for (let page = 1; page <= clanLeaderboardPages; page += 1) {
    if (page > 1) {
      await waitWhileLeased(read, pageDelayMs)
    }

    if (read.now().getTime() >= endsAtMs) {
      throw new Error(`read guild leaderboard: out of time at page ${page}`)
    }

    for (const entry of await readPage(read, page)) {
      entries.set(entry.clanId, entry)
    }
  }

  return [...entries.values()]
}

function utcDay(at: Date): string {
  return at.toISOString().slice(0, 10)
}

// a board that can't be read leaves the last one standing until the next run, so an outage neither spends attempts nor
// pauses V1. once there has been no board since the day before yesterday the run fails, which raises the dead-letter
// alert. a new error, since V1's own would pause it for every other caller
async function leaveToNextRun(dependencies: ClanLeaderboardJobDependencies, error: unknown): Promise<void> {
  const { database, now, logger } = dependencies

  logger.error('clan.leaderboard.failed', error)

  const newestDay = await readNewestLeaderboardDay(database)
  const yesterday = utcDay(new Date(now().getTime() - dayMs))

  if (newestDay === null || newestDay < yesterday) {
    const message = error instanceof Error ? error.message : 'unknown source failure'

    throw new Error(`no guild leaderboard since ${newestDay ?? 'the first run'}: ${message}`)
  }
}

// null when V1 couldn't give a complete board. our own failures and a lost lease are thrown
async function tryReadBoard(
  dependencies: ClanLeaderboardJobDependencies,
  read: BoardRead,
): Promise<ClanLeaderboardEntry[] | null> {
  try {
    return await readBoard(read)
  } catch (error) {
    if (error instanceof JobLeaseLostError || error instanceof ClanSourceAdmissionFailed) {
      throw error
    }

    await leaveToNextRun(dependencies, error)

    return null
  }
}

async function saveBoard(dependencies: ClanLeaderboardJobDependencies, entries: ClanLeaderboardEntry[]): Promise<void> {
  const { database, now, logger } = dependencies
  const collectedOn = utcDay(now())
  const rankedEntries = addPreviousRanks({ collectedOn, entries }, await readNewestLeaderboard(database))

  if (!rankedEntries) {
    await leaveToNextRun(dependencies, new Error('the guild leaderboard mixes the ranks of two weeks'))

    return
  }

  await saveLeaderboard(database, { collectedOn, entries: rankedEntries })
  logger.info('clan.leaderboard.collected', { collectedOn, guilds: entries.length })
}

async function runClanLeaderboard(
  dependencies: ClanLeaderboardJobDependencies,
  lease: Lease<ClanLeaderboardPayload>,
  tools: JobTools,
): Promise<AttemptOutcome> {
  const { createAdmittedSource, wait, now } = dependencies
  const admitSource = markAdmissionFailures(tools.createSourceAdmitter(`clan-leaderboard:${lease.leaseToken}`))
  const source = createAdmittedSource(admitSource)
  const entries = await tryReadBoard(dependencies, { source, wait, now, signal: tools.signal })

  if (entries) {
    await saveBoard(dependencies, entries)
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
