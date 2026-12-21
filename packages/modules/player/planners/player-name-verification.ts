import { randomUUID } from 'node:crypto'
import { parseBoundedInteger } from '@brawltome/foundation'
import type { AcceptOperationInput, AcceptOperationResult, Lease, SourceAdmitter } from '@brawltome/queue'
import { SourceAdmissionLimitedError } from '@brawltome/queue'
import type { Telemetry } from '@brawltome/telemetry'
import type { PlayerNameVerificationPayload } from '../jobs/player-name-verification-contract'
import { playerNameVerificationContract } from '../jobs/player-name-verification-contract'
import type { NameVerificationOutcome, PostgresPlayerNameVerifications } from '../name-verification'
import type { PostgresRankedPlayers } from '../ranked/postgres'
import type { V0RankedSource } from '../ranked/refresh'
import { refreshCanonicalRankedPlayer } from '../ranked/refresh'

// V1 leaderboard names can be stale upstream caches or newer than a months-old V0 name. a capped trickle of V0 ranked
// calls settles which. it stops when visitors push V0 usage up, so it never competes with them

export type PlayerNameVerificationConfig = {
  // 0 turns it off
  perWindow: number
  // only start a call while total V0 usage in the admission window is below this share of the limit
  maxUsageRatio: number
  dedupeMs: number
  staleRecheckMs: number
  intervalMs: number
  windowMs: number
}

export type SourceUsage = { used: number; limit: number }
type MetricOutcome = 'renamed' | 'unchanged' | 'failed' | 'skipped_budget' | 'resolved_free'

const dayMs = 24 * 60 * 60 * 1000

function ratio(value: string | undefined, fallback: number, name: string): number {
  const parsed = value === undefined ? fallback : Number(value)

  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1) {
    throw new Error(`${name} must be in (0, 1]`)
  }

  return parsed
}

// the caller passes the V0 admission window, a fact of the Brawlhalla API
export function readPlayerNameVerificationConfig(
  env: NodeJS.ProcessEnv,
  sourceWindowMs: number,
): PlayerNameVerificationConfig {
  return {
    // background V0 admission tops out at 150 of 180 calls per window
    perWindow: parseBoundedInteger(env.PLAYER_NAME_VERIFICATION_PER_WINDOW, {
      name: 'PLAYER_NAME_VERIFICATION_PER_WINDOW',
      fallback: 24,
      minimum: 0,
      maximum: 150,
    }),
    // above the freshness planner's cap (0.5) plus this trickle: that planner holds usage at its cap all day, so a
    // lower cap here was open about 1% of the time and renamed players waited days to be found by their new name
    maxUsageRatio: ratio(
      env.PLAYER_NAME_VERIFICATION_MAX_USAGE_RATIO,
      0.65,
      'PLAYER_NAME_VERIFICATION_MAX_USAGE_RATIO',
    ),
    dedupeMs:
      parseBoundedInteger(env.PLAYER_NAME_VERIFICATION_DEDUPE_DAYS, {
        name: 'PLAYER_NAME_VERIFICATION_DEDUPE_DAYS',
        fallback: 14,
        minimum: 1,
        maximum: 365,
      }) * dayMs,
    staleRecheckMs:
      parseBoundedInteger(env.PLAYER_NAME_VERIFICATION_STALE_RECHECK_DAYS, {
        name: 'PLAYER_NAME_VERIFICATION_STALE_RECHECK_DAYS',
        fallback: 60,
        minimum: 1,
        maximum: 365,
      }) * dayMs,
    intervalMs: parseBoundedInteger(env.PLAYER_NAME_VERIFICATION_INTERVAL_MS, {
      name: 'PLAYER_NAME_VERIFICATION_INTERVAL_MS',
      fallback: 60_000,
      minimum: 5_000,
      maximum: 15 * 60 * 1000,
    }),
    windowMs: sourceWindowMs,
  }
}

export function sourceBudgetOpen(usage: SourceUsage, maxUsageRatio: number): boolean {
  return usage.used < Math.floor(usage.limit * maxUsageRatio)
}

function recorder(telemetry: Telemetry | undefined) {
  return (write: (active: Telemetry) => void) => {
    if (!telemetry) {
      return
    }

    try {
      write(telemetry)
    } catch {
      return
    }
  }
}

export function createPlayerNameVerificationPlanner(deps: {
  config: PlayerNameVerificationConfig
  readSourceUsage: () => Promise<SourceUsage>
  readDemandIds?: () => Promise<number[]>
  verifications: Pick<PostgresPlayerNameVerifications, 'claim' | 'release'>
  operations: { accept(input: AcceptOperationInput<PlayerNameVerificationPayload>): Promise<AcceptOperationResult> }
  telemetry?: Telemetry
  now?: () => number
}) {
  const now = deps.now ?? Date.now
  const record = recorder(deps.telemetry)
  let nextRunAt = 0

  async function plan(): Promise<number> {
    const usage = await deps.readSourceUsage()

    if (!sourceBudgetOpen(usage, deps.config.maxUsageRatio)) {
      record((active) => {
        active.metrics.add('player_name_verifications_total', 1, { outcome: 'skipped_budget' })
        active.logger.info('player_name_verification.budget_closed', { used: usage.used, limit: usage.limit })
      })

      return 0
    }

    const { backlog, usedInWindow, claimed } = await deps.verifications.claim({
      perWindow: deps.config.perWindow,
      windowMs: deps.config.windowMs,
      dedupeMs: deps.config.dedupeMs,
      staleRecheckMs: deps.config.staleRecheckMs,
      demandIds: (await deps.readDemandIds?.()) ?? [],
    })

    record((active) => {
      for (const [tier, count] of Object.entries(backlog)) {
        active.metrics.set('player_name_verification_backlog', count, { tier })
      }
    })

    let enqueued = 0

    const releaseClaim = async (brawlhallaId: number, playerName: string) => {
      try {
        await deps.verifications.release(brawlhallaId, playerName)
      } catch (error) {
        record((active) => active.logger.error('player_name_verification.release_failed', error))
      }
    }

    for (const { brawlhallaId, playerName } of claimed) {
      try {
        // an operation already in flight for this player keeps the claim; its preparation checks the pair again
        const accepted = await deps.operations.accept({
          job: playerNameVerificationContract,
          dedupeKey: `player-name-verification:${brawlhallaId}`,
          operationKey: `player-name-verification:${brawlhallaId}:${randomUUID()}`,
          workClass: 'maintenance',
          payload: { brawlhallaId, playerName },
          provenance: { source: 'player-name-verification' },
        })

        if (accepted.outcome === 'accepted') {
          enqueued++
        } else if (accepted.outcome !== 'already-active') {
          await releaseClaim(brawlhallaId, playerName)
        }
      } catch (error) {
        record((active) => active.logger.error('player_name_verification.enqueue_failed', error))
        // no operation will run this claim, so it must not hold the pair (and the window budget) for a day
        await releaseClaim(brawlhallaId, playerName)
      }
    }

    if (claimed.length > 0) {
      record((active) =>
        active.logger.info('player_name_verification.planned', {
          ...backlog,
          usedInWindow,
          enqueued,
          sourceUsed: usage.used,
        }),
      )
    }

    return enqueued
  }

  return {
    // never throws: a failed plan only delays verification to the next interval
    async tick(): Promise<number> {
      if (deps.config.perWindow === 0 || now() < nextRunAt) {
        return 0
      }

      nextRunAt = now() + deps.config.intervalMs
      try {
        return await plan()
      } catch (error) {
        record((active) => active.logger.error('player_name_verification.plan_failed', error))

        return 0
      }
    },
  }
}

const metricOutcome = (outcome: NameVerificationOutcome): MetricOutcome =>
  outcome === 'confirmed_stale' ? 'unchanged' : outcome

export async function executePlayerNameVerification(deps: {
  config: PlayerNameVerificationConfig
  verification: { brawlhallaId: number; playerName: string }
  readSourceUsage: () => Promise<SourceUsage>
  verifications: Pick<PostgresPlayerNameVerifications, 'prepare' | 'release' | 'recordChecked' | 'recordFailed'>
  refreshRanked(onAttempt: () => void): Promise<void>
  telemetry?: Telemetry
}): Promise<MetricOutcome> {
  const { brawlhallaId, playerName } = deps.verification
  const record = recorder(deps.telemetry)

  const finish = (outcome: MetricOutcome, error?: unknown) => {
    record((active) => {
      active.metrics.add('player_name_verifications_total', 1, { outcome })
      if (error) {
        active.logger.warn('player_name_verification.completed', { brawlhallaId, outcome })
      } else {
        active.logger.info('player_name_verification.completed', { brawlhallaId, outcome })
      }
    })

    return outcome
  }

  // a visit or monitoring refresh since the claim settled it, or the leaderboard moved on: no call needed
  const preparation = await deps.verifications.prepare(brawlhallaId, playerName)

  if (preparation.state !== 'needed') {
    return finish('resolved_free')
  }

  // queued work may run long after planning, so the usage gate is checked again right before spending the call
  if (deps.config.perWindow === 0 || !sourceBudgetOpen(await deps.readSourceUsage(), deps.config.maxUsageRatio)) {
    await deps.verifications.release(brawlhallaId, playerName)

    return finish('skipped_budget')
  }

  let attempted = false

  try {
    await deps.refreshRanked(() => {
      attempted = true
    })
  } catch (error) {
    if (!attempted) {
      // no call was made, so the claim neither counts against the window nor dedupes the pair
      await deps.verifications.release(brawlhallaId, playerName)

      return finish(error instanceof SourceAdmissionLimitedError ? 'skipped_budget' : 'failed', error)
    }

    return finish(metricOutcome(await deps.verifications.recordFailed(brawlhallaId, playerName)), error)
  }

  return finish(metricOutcome(await deps.verifications.recordChecked(brawlhallaId, playerName)))
}

// applies the V0 ranked snapshot through the normal ranked refresh path, fenced by the operation lease
export function createPlayerNameVerificationExecutor(deps: {
  config: PlayerNameVerificationConfig
  readSourceUsage: () => Promise<SourceUsage>
  verifications: Pick<PostgresPlayerNameVerifications, 'prepare' | 'release' | 'recordChecked' | 'recordFailed'>
  rankedPlayers: PostgresRankedPlayers
  rankedSource(admitSourceCall: SourceAdmitter): V0RankedSource
  telemetry?: Telemetry
}) {
  return async (lease: Lease<PlayerNameVerificationPayload>, admitSourceCall: SourceAdmitter) => {
    const source = deps.rankedSource(admitSourceCall)

    return executePlayerNameVerification({
      config: deps.config,
      verification: lease.payload,
      readSourceUsage: deps.readSourceUsage,
      verifications: deps.verifications,
      telemetry: deps.telemetry,
      refreshRanked: async (onAttempt) => {
        await refreshCanonicalRankedPlayer(
          deps.rankedPlayers,
          {
            getRanked: (brawlhallaId, options) =>
              source.getRanked(brawlhallaId, {
                ...options,
                onAttempt: () => {
                  onAttempt()
                  options.onAttempt()
                },
              }),
          },
          lease.payload.brawlhallaId,
          { caller: 'background' },
          {
            operationId: lease.operationId,
            effectOperationId: lease.effectOperationId,
            leaseOwner: lease.leaseOwner,
            leaseToken: lease.leaseToken,
            effectCreatedAt: lease.effectCreatedAt,
            section: 'ranked',
          },
        )
      },
    })
  }
}
