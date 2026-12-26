import '@tanstack/react-start/server-only'
import type { PlayerContract } from '@brawltome/contracts'
import { MAX_PLAYERS_PER_REQUEST, playerAnswerSchema, playersAnswerSchema } from '@brawltome/contracts'
import { ApiAnswerError, readApi } from './api'
import { optionalRead, readOptional } from './optional-read'

// null for a player we never saw
export async function readPlayer(brawlhallaId: number, description: string): Promise<PlayerContract | null> {
  try {
    const { player } = await readApi(`/players/${brawlhallaId}`, playerAnswerSchema, description)

    return player
  } catch (error) {
    if (error instanceof ApiAnswerError && error.status === 404) {
      return null
    }

    throw error
  }
}

// as many as one request may ask for
export function inBatches(brawlhallaIds: number[]): number[][] {
  const batches: number[][] = []

  for (let start = 0; start < brawlhallaIds.length; start += MAX_PLAYERS_PER_REQUEST) {
    batches.push(brawlhallaIds.slice(start, start + MAX_PLAYERS_PER_REQUEST))
  }

  return batches
}

type ManyPlayers = {
  players: PlayerContract[]
  // false when a part of them couldn't be read
  hasAllPlayers: boolean
}

// players that only decorate a page, without the ones we never saw
export async function readManyPlayers(brawlhallaIds: number[], description: string): Promise<ManyPlayers> {
  const readBatch = (ids: number[]) =>
    readOptional(() => readApi(`/players?ids=${ids.join(',')}`, playersAnswerSchema, description, optionalRead), null)

  const answers = await Promise.all(inBatches(brawlhallaIds).map(readBatch))

  return {
    players: answers.flatMap((answer) => answer?.players ?? []),
    hasAllPlayers: answers.every((answer) => answer !== null),
  }
}
