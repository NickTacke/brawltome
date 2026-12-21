import type { FreshnessPlannerConfig } from './planners/freshness-planner'
import { readFreshnessPlannerConfig } from './planners/freshness-planner'
import type { PlayerNameVerificationConfig } from './planners/player-name-verification'
import { readPlayerNameVerificationConfig } from './planners/player-name-verification'
import type { RankedCoveragePlannerConfig } from './planners/ranked-coverage-planner'
import { readRankedCoveragePlannerConfig } from './planners/ranked-coverage-planner'

type Env = Record<string, string | undefined>

export type PlayerConfig = {
  freshness: FreshnessPlannerConfig
  rankedCoverage: RankedCoveragePlannerConfig
  nameVerification: PlayerNameVerificationConfig
}

// the caller passes the V0 admission window, a fact of the Brawlhalla API
export function readPlayerConfig(env: Env, options: { sourceWindowMs: number }): PlayerConfig {
  return {
    freshness: readFreshnessPlannerConfig(env),
    rankedCoverage: readRankedCoveragePlannerConfig(env),
    nameVerification: readPlayerNameVerificationConfig(env, options.sourceWindowMs),
  }
}
