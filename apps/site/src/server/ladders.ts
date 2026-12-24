import '@tanstack/react-start/server-only'
import { rankedLaddersSchema } from '@brawltome/contracts'
import { lowestRating, ratingStep, regionLadderOf } from '../components/stats/ladder'
import type { Ladders } from '../components/stats/stats-regions'
import { readApi } from './api'
import { cachedRead } from './cached-read'

// the api keeps its answers for longer, so a short copy here only saves the trip. the retry counts from the start of a
// read, so it has to outlast the longest one
export const statsCacheTimes = { freshMs: 60_000, retryMs: 30_000 }

export type LaddersLoader = () => Promise<Ladders | null>

// the site counts in these steps, and any other would shift every number on it
async function readLadders(options?: { timeoutMs: number }): Promise<Ladders | null> {
  const answer = await readApi('/ladders', rankedLaddersSchema, 'load the ladders', options)

  if (!answer) {
    return null
  }

  if (answer.lowestRating !== lowestRating || answer.ratingStep !== ratingStep) {
    throw new Error('load the ladders: other rating steps than the page counts in')
  }

  return { season: answer.season, startsAt: answer.startsAt, ladders: answer.ladders.map(regionLadderOf) }
}

export function createLaddersLoader(options?: { timeoutMs: number }): LaddersLoader {
  const load = cachedRead(() => readLadders(options), statsCacheTimes)

  return () => load()
}
