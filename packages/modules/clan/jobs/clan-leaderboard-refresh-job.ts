import type { AttemptOutcome, JobDefinition, JobTools, Lease, SourceAdmitter } from '@brawltome/queue'
import { defineJob, JobLeaseLostError } from '@brawltome/queue'
import type { DueClan } from '../db/list-due-leaderboard-clans'
import { listDueLeaderboardClans } from '../db/list-due-leaderboard-clans'
import { listDueQuietClanIds } from '../db/list-due-quiet-clans'
import { areGuildPointsPaused } from '../domain/guild-week'
import type { ClanRefreshSection } from '../domain/refresh-section'
import { isRateLimited } from '../domain/source-failure'
import type { ClanLeaderboardPayload } from './clan-leaderboard-contracts'
import { clanLeaderboardRefreshContract } from './clan-leaderboard-contracts'
import type { ClanLeaderboardJobDependencies } from './clan-leaderboard-job'
import type { RateClansDependencies } from './rate-clans'
import { rateClans } from './rate-clans'
import type { ClanRefreshResult, ClanSectionStore, ClanSource } from './refresh-clan'
import { processRefreshClanSection } from './refresh-clan'

// the 2,400 or so guilds on the rankings need about 70 a run on average and the 5,000 others about 17, but those refreshed
// together come due together, and a new week brings hundreds of unknown ones: a full run takes about four minutes and
// 22% of the calls V1 allows
export const clanLeaderboardRefreshGuilds = 200
export const clanLeaderboardRefreshIntervalMs = 5 * 60 * 1000

// a slow V1 gives up the maintenance slot after this long and leaves the rest of the guilds to the next run
export const clanLeaderboardRefreshLimitMs = 4.5 * 60 * 1000

// from the top of the all-time points and of the lifetime xp
export const allTimeLeaderboardGuilds = 500

const hourMs = 60 * 60 * 1000

// the points of this week are at most this far behind for a guild on the rankings
const profileStaleMs = 3 * hourMs

// while points stand still the weekly snapshot needs the time, and it reads every guild anyway
const pausedProfileStaleMs = 12 * hourMs

// often enough to notice a quiet guild that starts playing
const quietProfileStaleMs = 24 * hourMs
const rosterStaleMs = 24 * hourMs
const restAfterCheckMs = hourMs

// guilds that are gone stay on the rankings. each failed check costs a run about half a minute of waiting, and fails that
// page for everybody meanwhile. an outage makes guilds we have just heard of look the same, so those are asked sooner
const brokenAfterMs = 48 * hourMs
const brokenRestMs = 24 * hourMs
const unansweredRestMs = 4 * hourMs

// the weekly snapshot asks every guild once a week, so a quiet one that is gone is out of here a week later
const quietAnsweredMs = 8 * 24 * hourMs

const guildDelayMs = 250

// V1's cache keeps an error for 10 s, at times up to 20 s, and gives it to every guild asked for on the same page. so a
// guild that is gone makes the healthy ones after it fail too
export const sharedErrorMs = 12 * 1000

// guilds in a row that fail before the run takes V1 to be down and leaves the rest to the next one
const outageGuilds = 3

export type ClanLeaderboardRefreshJobDependencies = Omit<ClanLeaderboardJobDependencies, 'createAdmittedSource'> & {
  clans: ClanSectionStore
  // the Brawlhalla client, with every call going through this attempt's admission
  createAdmittedSource: (admitSource: SourceAdmitter) => ClanSource
  readMemberRatings: RateClansDependencies['readMemberRatings']
}

type RefreshRun = {
  dependencies: ClanLeaderboardRefreshJobDependencies
  source: ClanSource
  signal: AbortSignal
  endsAtMs: number
  // when each page last failed, so it isn't asked again while it may still answer with that error
  failedAtMs: Map<ClanRefreshSection, number>
}

// the guilds on the rankings first, then the others in what is left of the run. a quiet one that failed rests for a day,
// the time in which a healthy one is read once
async function listDueClans({ database, now }: ClanLeaderboardRefreshJobDependencies): Promise<DueClan[]> {
  const at = now()
  const nowMs = at.getTime()
  const arePointsPaused = areGuildPointsPaused(at)

  const restRules = {
    restedBefore: new Date(nowMs - restAfterCheckMs),
    brokenBefore: new Date(nowMs - brokenAfterMs),
    brokenRestedBefore: new Date(nowMs - brokenRestMs),
    unansweredRestedBefore: new Date(nowMs - unansweredRestMs),
  }

  const rankedClans = await listDueLeaderboardClans(database, {
    ...restRules,
    profileStaleBefore: new Date(nowMs - (arePointsPaused ? pausedProfileStaleMs : profileStaleMs)),
    rosterStaleBefore: new Date(nowMs - rosterStaleMs),
    allTimeClans: allTimeLeaderboardGuilds,
    limit: clanLeaderboardRefreshGuilds,
  })

  if (arePointsPaused) {
    return rankedClans
  }

  const quietStaleBefore = new Date(nowMs - quietProfileStaleMs)

  const quietClanIds = await listDueQuietClanIds(database, {
    ...restRules,
    restedBefore: quietStaleBefore,
    profileStaleBefore: quietStaleBefore,
    answeredAfter: new Date(nowMs - quietAnsweredMs),
    exceptClanIds: rankedClans.map(({ clanId }) => clanId),
    limit: clanLeaderboardRefreshGuilds - rankedClans.length,
  })

  return [...rankedClans, ...quietClanIds.map((clanId): DueClan => ({ clanId, sections: ['profile'] }))]
}

function isOutOfTime({ dependencies, endsAtMs }: RefreshRun): boolean {
  return dependencies.now().getTime() >= endsAtMs
}

async function askForSection(run: RefreshRun, clanId: number, section: ClanRefreshSection): Promise<ClanRefreshResult> {
  const { clans, now, wait } = run.dependencies
  const failedAtMs = run.failedAtMs.get(section) ?? Number.NEGATIVE_INFINITY
  const waitMs = failedAtMs + sharedErrorMs - now().getTime()

  if (waitMs > 0) {
    await wait(waitMs, run.signal)
  }

  if (run.signal.aborted) {
    throw new JobLeaseLostError()
  }

  const result = await processRefreshClanSection(clans, run.source, clanId, section, 'background', now())

  if (result.outcome === 'preserved') {
    run.failedAtMs.set(section, now().getTime())
  }

  return result
}

// the first failure can be the error of another guild, one after the wait is most likely this guild's own
async function refreshSection(
  run: RefreshRun,
  clanId: number,
  section: ClanRefreshSection,
): Promise<ClanRefreshResult> {
  const result = await askForSection(run, clanId, section)

  if (result.outcome === 'published' || isOutOfTime(run)) {
    return result
  }

  return askForSection(run, clanId, section)
}

// how many of the due sections failed, or 'rate-limited' when V1 needs a rest
async function refreshClan(run: RefreshRun, due: DueClan): Promise<number | 'rate-limited'> {
  const { logger } = run.dependencies
  const { clanId } = due
  let failedSections = 0

  for (const section of due.sections) {
    try {
      const result = await refreshSection(run, clanId, section)

      if (result.outcome === 'preserved') {
        failedSections += 1
        logger.error('clan.leaderboard_refresh.failed', new Error(result.error), { clanId, section })
      }
    } catch (error) {
      if (isRateLimited(error)) {
        return 'rate-limited'
      }

      throw error
    }
  }

  return failedSections
}

async function refreshClans(run: RefreshRun, dueClans: DueClan[]) {
  const { wait } = run.dependencies
  let refreshed = 0
  let failed = 0
  let failedInARow = 0

  for (const due of dueClans) {
    const failedSections = await refreshClan(run, due)

    if (failedSections === 'rate-limited') {
      break
    }

    if (failedSections === 0) {
      refreshed += 1
    } else {
      failed += 1
    }

    // a section that did answer shows V1 is up
    failedInARow = failedSections === due.sections.length ? failedInARow + 1 : 0

    if (failedInARow === outageGuilds) {
      break
    }

    await wait(guildDelayMs, run.signal)

    if (run.signal.aborted || isOutOfTime(run)) {
      break
    }
  }

  return { refreshed, failed }
}

// writes aren't fenced by the lease: a publication is ordered by its check time, so a worker that lost it can't put
// older data over newer
async function runClanLeaderboardRefresh(
  dependencies: ClanLeaderboardRefreshJobDependencies,
  lease: Lease<ClanLeaderboardPayload>,
  tools: JobTools,
): Promise<AttemptOutcome> {
  const admitSource = tools.createSourceAdmitter(`clan-leaderboard-refresh:${lease.leaseToken}`)
  const source = dependencies.createAdmittedSource(admitSource)
  const dueClans = await listDueClans(dependencies)

  const run: RefreshRun = {
    dependencies,
    source,
    signal: tools.signal,
    endsAtMs: dependencies.now().getTime() + clanLeaderboardRefreshLimitMs,
    failedAtMs: new Map(),
  }

  const progress = await refreshClans(run, dueClans)
  const rated = await rateClans(dependencies)

  dependencies.logger.info('clan.leaderboard_refresh.run', { due: dueClans.length, ...progress, rated })

  return (await tools.queue.complete(lease)) === 'lease-lost' ? 'lease_lost' : 'succeeded'
}

export function createClanLeaderboardRefreshJob(
  dependencies: ClanLeaderboardRefreshJobDependencies,
): JobDefinition<ClanLeaderboardPayload> {
  return defineJob<ClanLeaderboardPayload>({
    ...clanLeaderboardRefreshContract,
    failureCode: 'clan_leaderboard_refresh_failed',
    run: (lease, tools) => runClanLeaderboardRefresh(dependencies, lease, tools),
  })
}
