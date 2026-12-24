import type { LadderAnswerContract, LadderModeContract, SeasonStartContract } from '@brawltome/contracts'
import { everyRegion } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import { createReadCache } from '@brawltome/foundation'
import { rankedRegions } from '@brawltome/game-data/ranked'
import { ladderShares } from '../../domain/ladder-shares'
import { firstDetectedSeason } from '../../domain/season-starts'
import { ladderRatingStep, readLadderSteps } from './read-steps'

// counting goes through a whole table, and a season's ladder moves slowly
const ladderLifetimeMs = 15 * 60 * 1000

// every region on its own, and all of them together
async function readLadder(
  database: Database,
  seasons: readonly SeasonStartContract[],
  mode: LadderModeContract,
): Promise<LadderAnswerContract> {
  const current = seasons.at(-1)

  if (!current) {
    throw new Error(`read the ${mode} ladder: no season is known`)
  }

  const { season, startsAt } = current
  const countedAt = new Date().toISOString()

  // until a season start has been detected any standing could be from an older season
  const steps = season >= firstDetectedSeason ? await readLadderSteps(database, mode, startsAt) : []

  const ladders = rankedRegions.map((region) => {
    const ownSteps = steps.filter((step) => step.region === region)

    return { region, ...ladderShares(ownSteps, ladderRatingStep) }
  })

  const everyone = { region: everyRegion, ...ladderShares(steps, ladderRatingStep) }

  return { season, seasonStartedAt: startsAt, countedAt, mode, ladders: [...ladders, everyone] }
}

export type LadderReader = (mode: LadderModeContract) => Promise<LadderAnswerContract>

export function createLadderReader(
  database: Database,
  cachedSeasonStarts: () => Promise<SeasonStartContract[]>,
): LadderReader {
  const cachedLadder = (mode: LadderModeContract) =>
    createReadCache(async () => readLadder(database, await cachedSeasonStarts(), mode), ladderLifetimeMs)

  const readers = { '1v1': cachedLadder('1v1'), '2v2': cachedLadder('2v2'), solo2v2: cachedLadder('solo2v2') }

  return (mode) => readers[mode]()
}
