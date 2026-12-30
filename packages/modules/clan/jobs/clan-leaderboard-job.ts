import { isDeepStrictEqual } from 'node:util'
import type { Database } from '@brawltome/foundation'
import type { AttemptOutcome, JobDefinition, JobTools, Lease, SourceAdmitter } from '@brawltome/queue'
import { defineJob, JobLeaseLostError, markAdmissionFailures, SourceAdmissionFailedError } from '@brawltome/queue'
import { listEarlierLeaderboards } from '../db/list-earlier-leaderboards'
import { readNewestLeaderboardDay } from '../db/read-newest-leaderboard-day'
import { saveLeaderboard } from '../db/save-leaderboard'
import type { ClanLeaderboardEntry } from '../domain/guild-leaderboard'
import { parseGuildLeaderboardPage } from '../domain/guild-leaderboard'
import { rankedWeekEnding, utcDay } from '../domain/guild-week'
import { addPreviousRanks, isOfAnotherWeek } from '../domain/previous-ranks'
import { isRateLimited } from '../domain/source-failure'
import type { ClanLeaderboardPayload } from './clan-leaderboard-contracts'
import { clanLeaderboardContract } from './clan-leaderboard-contracts'
import { guildRetryDelaysMs } from './weekly-snapshot-fetch'

// V1 lists 10 guilds a page, so this is the top 2,000. it takes about two minutes
export const clanLeaderboardPages = 200
export const clanLeaderboardIntervalMs = 3 * 60 * 60 * 1000

const pageDelayMs = 200

// a slow V1 gives up the maintenance slot after this long, five times what a board takes
export const clanLeaderboardLimitMs = 10 * 60 * 1000

const dayMs = 24 * 60 * 60 * 1000

// at the end of a week the last whole day of the one before is up to 8 days back
const earlierBoardDays = 8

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

// one failed call makes V1 fail every page for the next 10 to 20 seconds, which is worth waiting out. a rate limit isn't:
// the next run is soon enough
async function readPage(read: BoardRead, page: number): Promise<ClanLeaderboardEntry[]> {
  for (const delayMs of guildRetryDelaysMs) {
    try {
      return await readPageOnce(read, page)
    } catch (error) {
      if (isRateLimited(error) || error instanceof SourceAdmissionFailedError) {
        throw error
      }
    }

    await waitWhileLeased(read, delayMs)
  }

  return readPageOnce(read, page)
}

async function readPages(read: BoardRead, endsAtMs: number): Promise<ClanLeaderboardEntry[][]> {
  const pages: ClanLeaderboardEntry[][] = []

  for (let page = 1; page <= clanLeaderboardPages; page += 1) {
    await waitWhileLeased(read, pageDelayMs)

    if (read.now().getTime() >= endsAtMs) {
      throw new Error(`read guild leaderboard: out of time at page ${page}`)
    }

    pages.push(await readPage(read, page))
  }

  return pages
}

// the game's week can turn over while the pages are read, which would mix the ranks of two weeks. the last page shows
// it, since the guilds down there change every week, so it is read once before all the others too
async function readBoard(read: BoardRead): Promise<ClanLeaderboardEntry[]> {
  const endsAtMs = read.now().getTime() + clanLeaderboardLimitMs
  const lastPageBefore = await readPage(read, clanLeaderboardPages)
  const pages = await readPages(read, endsAtMs)

  if (!isDeepStrictEqual(pages.at(-1), lastPageBefore)) {
    throw new Error('read guild leaderboard: the ranks changed while the pages were read')
  }

  // a guild that is on two pages counts once, as on the later one
  const entries = new Map(pages.flat().map((entry) => [entry.clanId, entry]))

  return [...entries.values()]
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
    if (error instanceof JobLeaseLostError || error instanceof SourceAdmissionFailedError) {
      throw error
    }

    await leaveToNextRun(dependencies, error)

    return null
  }
}

async function saveBoard(
  { database, now, logger }: ClanLeaderboardJobDependencies,
  entries: ClanLeaderboardEntry[],
): Promise<void> {
  const collectedAt = now()
  const collectedOn = utcDay(collectedAt)
  const from = utcDay(new Date(collectedAt.getTime() - earlierBoardDays * dayMs))
  const earlierBoards = await listEarlierLeaderboards(database, { from, before: collectedOn })
  const [lastBoard] = earlierBoards
  const weekEnding = rankedWeekEnding(collectedAt, lastBoard !== undefined && isOfAnotherWeek(entries, lastBoard))

  await saveLeaderboard(database, { collectedOn, weekEnding, entries: addPreviousRanks(entries, earlierBoards) })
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
