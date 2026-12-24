import '@tanstack/react-start/server-only'
import type { LadderAnswerContract, LadderModeContract } from '@brawltome/contracts'
import { ladderAnswerSchema, leaderboardRegions } from '@brawltome/contracts'
import type { RegionLadder } from '../components/stats/ladder'
import { regionLadderOf } from '../components/stats/ladder'
import type { Ladders } from '../components/stats/stats-regions'
import { readApi } from './api'
import { cachedRead } from './cached-read'

// the api keeps its answers for longer, so a short copy here only saves the trip. the retry counts from the start of a
// read, so it has to outlast the longest one
export const statsCacheTimes = { freshMs: 60_000, retryMs: 30_000 }

export type LaddersLoader = () => Promise<Ladders | null>

type LaddersOptions = { modes: readonly LadderModeContract[]; timeoutMs?: number }

function regionLaddersOf({ mode, ladders }: LadderAnswerContract): RegionLadder[] {
  return leaderboardRegions.map((region) => {
    const ladder = ladders.find((candidate) => candidate.region === region)

    return regionLadderOf({ mode, region }, ladder?.steps ?? [])
  })
}

async function readLadders({ modes, timeoutMs }: LaddersOptions): Promise<Ladders> {
  const answers = await Promise.all(
    modes.map((mode) => readApi(`/ladders/${mode}`, ladderAnswerSchema, `load the ${mode} ladders`, { timeoutMs })),
  )

  const newest = answers.reduce((latest, answer) => (answer.season > latest.season ? answer : latest))

  // the api keeps each mode for its own quarter of an hour, so after a reset one can still be about the old season
  const current = answers.map((answer) => (answer.season === newest.season ? answer : { ...answer, ladders: [] }))

  return { season: newest.season, startsAt: newest.seasonStartedAt, ladders: current.flatMap(regionLaddersOf) }
}

export function createLaddersLoader(options: LaddersOptions): LaddersLoader {
  const load = cachedRead(() => readLadders(options), statsCacheTimes)

  return () => load()
}
