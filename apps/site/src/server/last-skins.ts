import '@tanstack/react-start/server-only'
import type { LastSkinsContract, LeaderboardIdentity } from '@brawltome/contracts'
import { lastSkinsSchema } from '@brawltome/contracts'
import type { Dressed } from '../components/home/entry-players'
import { entryPlayers } from '../components/home/entry-players'
import { readApi } from './api'
import { readOptional } from './optional-read'
import { inBatches } from './read-players'

// a leaderboard waits for this read, and without it every player still has the picture of their legend
const lastSkinsTimeoutMs = 1_000

// the skin a player wore last on a legend, null when we have no match of it
export type LastSkins = (brawlhallaId: number, legendKey: string | null) => number | null

function keyOf(brawlhallaId: number, legendKey: string | null): string {
  return `${brawlhallaId} ${legendKey}`
}

async function readBatch(brawlhallaIds: number[]): Promise<LastSkinsContract['skins']> {
  const path = `/last-skins?ids=${brawlhallaIds.join(',')}`
  const { skins } = await readApi(path, lastSkinsSchema, 'load last skins', { timeoutMs: lastSkinsTimeoutMs })

  return skins
}

export async function readLastSkins(brawlhallaIds: number[]): Promise<LastSkins> {
  const batches = inBatches([...new Set(brawlhallaIds)])
  const skins = await Promise.all(batches.map((batch) => readOptional(() => readBatch(batch), [])))
  const skinByKey = new Map(skins.flat().map((skin) => [keyOf(skin.brawlhallaId, skin.legendKey), skin.skinId]))

  return (brawlhallaId, legendKey) => skinByKey.get(keyOf(brawlhallaId, legendKey)) ?? null
}

type Entry = { identity: LeaderboardIdentity }

export function playerIdsOf(entries: Entry[]): number[] {
  return entries.flatMap(entryPlayers).map(({ brawlhallaId }) => brawlhallaId)
}

export function dress<Row extends Entry>(entry: Row, lastSkinOf: LastSkins): Dressed<Row> {
  const lastSkinIds = entryPlayers(entry).map(({ brawlhallaId, bestLegendNameKey }) =>
    lastSkinOf(brawlhallaId, bestLegendNameKey ?? null),
  )

  // most players have no match, so most rows stay as they are
  return lastSkinIds.some((skinId) => skinId !== null) ? { ...entry, lastSkinIds } : entry
}

export async function withLastSkins<Row extends Entry>(entries: Row[]): Promise<Array<Dressed<Row>>> {
  const lastSkinOf = await readLastSkins(playerIdsOf(entries))

  return entries.map((entry) => dress(entry, lastSkinOf))
}
