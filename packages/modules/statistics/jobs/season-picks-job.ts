import type { Database } from '@brawltome/foundation'
import type { LadderPlayer } from '@brawltome/player'
import {
  countSeasonPlayers,
  firstDetectedSeason,
  readLadderPlayers,
  readSeasonStarts,
  sampleLadderPlayers,
} from '@brawltome/player'
import type { AttemptOutcome, JobDefinition, JobTools, Lease, SourceAdmitter } from '@brawltome/queue'
import { defineJob, SourceAdmissionLimitedError, sourceRetryAfterMs } from '@brawltome/queue'
import { postponePicks, readCheckedPlayers, savePicks } from '../db/season-picks'
import { pickGamesFloor, pickRatingFloor } from '../domain/pick-sample'
import { platinumRatingFloor, platinumSampleSizes, playersDue } from '../domain/season-picks-plan'
import type { RankedEvidence } from '../source'
import { decodeRankedEvidence } from '../source'
import type { SeasonPicksPayload } from './season-picks-contract'
import { seasonPicksContract } from './season-picks-contract'

// 300 players an hour, so all of diamond is seen within a day of a season and 11,000 players fit in the six days
// between two reads of the same one. it takes under 2% of the calls V1 allows
export const seasonPicksPlayersPerRun = 25
export const seasonPicksIntervalMs = 5 * 60 * 1000

const playerDelayMs = 500

// V1 drops out for everybody at once and answers 404 or 500 meanwhile, also for players who exist. nine in ten times
// that is over within a minute, so the waits together outlast it
export const readRetryDelaysMs = [2_000, 10_000, 20_000, 30_000] as const

// on a day when V1 keeps dropping out a run could wait for an hour instead of leaving the rest to the next one
const runLimitMs = 4 * 60 * 1000

// players in a row that fail before the run takes V1 to be down and leaves the rest to the next one
const outagePlayers = 3

export type SeasonPicksSource = {
  getPlayerStatsV1Payload(
    brawlhallaId: number,
    mode: 'ranked_1v1',
    options: { caller: 'background' },
  ): Promise<unknown | null>
}

export type SeasonPicksJobDependencies = {
  database: Database
  // the Brawlhalla client, with every call going through this attempt's admission
  createAdmittedSource: (admitSource: SourceAdmitter) => SeasonPicksSource
  wait: (delayMs: number, signal: AbortSignal) => Promise<void>
  now: () => Date
  logger: {
    info(event: string, fields: Record<string, unknown>): void
    error(event: string, error: unknown, fields?: Record<string, unknown>): void
  }
}

type PicksRun = {
  startsAt: string
  source: SeasonPicksSource
  signal: AbortSignal
  dependencies: SeasonPicksJobDependencies
}

type PlayerRead = { evidence: RankedEvidence } | { error: unknown }

// admission itself failed, which is our database and says nothing about the player, so the run is retried
class AdmissionFailedError extends Error {}

function markAdmissionFailures(admitSource: SourceAdmitter): SourceAdmitter {
  return async (domain) => {
    try {
      await admitSource(domain)
    } catch (error) {
      if (error instanceof SourceAdmissionLimitedError) {
        throw error
      }

      throw new AdmissionFailedError(`admit season picks at ${domain}: failed`, { cause: error })
    }
  }
}

async function listPlayers(database: Database, startsAt: string): Promise<LadderPlayer[]> {
  const diamond = { startsAt, ratingFloor: pickRatingFloor, gamesFloor: pickGamesFloor }
  const platinum = { ...diamond, ratingFloor: platinumRatingFloor }

  const [diamondPlayers, ladder] = await Promise.all([
    readLadderPlayers(database, diamond),
    countSeasonPlayers(database, platinum),
  ])

  const platinumPlayers = await sampleLadderPlayers(database, {
    ...platinum,
    ratingCeiling: pickRatingFloor,
    playersByRegion: platinumSampleSizes(ladder),
  })

  return [...diamondPlayers, ...platinumPlayers]
}

async function readPlayerOnce(source: SeasonPicksSource, brawlhallaId: number): Promise<PlayerRead> {
  try {
    const payload = await source.getPlayerStatsV1Payload(brawlhallaId, 'ranked_1v1', { caller: 'background' })

    if (payload === null) {
      throw new Error(`read season picks of player ${brawlhallaId}: no ranked profile`)
    }

    return { evidence: decodeRankedEvidence(payload, brawlhallaId) }
  } catch (error) {
    if (error instanceof AdmissionFailedError) {
      throw error
    }

    return { error }
  }
}

// a rate limit is not the player's fault, and the next run is soon enough
function isRateLimited(read: PlayerRead): boolean {
  return 'error' in read && sourceRetryAfterMs(read.error) !== null
}

async function readPlayer({ source, signal, dependencies }: PicksRun, brawlhallaId: number): Promise<PlayerRead> {
  let read = await readPlayerOnce(source, brawlhallaId)

  for (const delayMs of readRetryDelaysMs) {
    if ('evidence' in read || isRateLimited(read)) {
      return read
    }

    await dependencies.wait(delayMs, signal)

    if (signal.aborted) {
      return read
    }

    read = await readPlayerOnce(source, brawlhallaId)
  }

  return read
}

// a player who fails waits a day, so a few broken profiles can't hold up everybody behind them
async function recordRead(run: PicksRun, player: LadderPlayer, read: PlayerRead): Promise<void> {
  const { database, logger, now } = run.dependencies
  const checked = { startsAt: run.startsAt, player, checkedAt: now() }

  if ('evidence' in read) {
    await savePicks(database, { ...checked, evidence: read.evidence })

    return
  }

  logger.error('statistics.season_picks.read_failed', read.error, { brawlhallaId: player.brawlhallaId })
  await postponePicks(database, checked)
}

async function collectPlayers(run: PicksRun, players: LadderPlayer[]) {
  const { now, wait } = run.dependencies
  const endsAtMs = now().getTime() + runLimitMs
  let stored = 0
  let failed = 0
  let failedInARow = 0

  for (const player of players) {
    const read = await readPlayer(run, player.brawlhallaId)

    if (run.signal.aborted || isRateLimited(read)) {
      break
    }

    await recordRead(run, player, read)

    if ('evidence' in read) {
      stored += 1
      failedInARow = 0
    } else {
      failed += 1
      failedInARow += 1
    }

    if (failedInARow === outagePlayers || now().getTime() >= endsAtMs) {
      break
    }

    await wait(playerDelayMs, run.signal)
  }

  return { stored, failed }
}

// writes aren't fenced by the lease: a read counts just as much from a worker that has lost it
async function runSeasonPicks(
  dependencies: SeasonPicksJobDependencies,
  lease: Lease<SeasonPicksPayload>,
  tools: JobTools,
): Promise<AttemptOutcome> {
  const { database, logger, now } = dependencies
  const current = (await readSeasonStarts(database)).at(-1)

  if (current && current.season >= firstDetectedSeason) {
    const { startsAt } = current

    const [players, checkedPlayers] = await Promise.all([
      listPlayers(database, startsAt),
      readCheckedPlayers(database, startsAt),
    ])

    const due = playersDue(players, checkedPlayers, now())
    const admitSource = markAdmissionFailures(tools.createSourceAdmitter(`season-picks:${lease.leaseToken}`))
    const source = dependencies.createAdmittedSource(admitSource)
    const run = { startsAt, source, signal: tools.signal, dependencies }
    const progress = await collectPlayers(run, due.slice(0, seasonPicksPlayersPerRun))

    logger.info('statistics.season_picks.run', { season: current.season, due: due.length, ...progress })
  }

  return (await tools.queue.complete(lease)) === 'lease-lost' ? 'lease_lost' : 'succeeded'
}

export function createSeasonPicksJob(dependencies: SeasonPicksJobDependencies): JobDefinition<SeasonPicksPayload> {
  return defineJob<SeasonPicksPayload>({
    ...seasonPicksContract,
    failureCode: 'season_picks_failed',
    run: (lease, tools) => runSeasonPicks(dependencies, lease, tools),
  })
}
