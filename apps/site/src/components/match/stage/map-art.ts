import type { StageArt } from '@brawltome/contracts'
import type { MapFile, Replay } from '@brawltome/replay-player'
import { mapArtUrl } from '@brawltome/replay-player'
import { z } from 'zod'

export type PlacedArt = StageArt & { url: string }

export type MapArtAssets = Pick<MapFile, 'artAssets'>

const mapArtAssetsSchema = z.object({ artAssets: z.record(z.string(), z.string()).optional() })

// a piece the export left out, or whose image would lie outside the store, is skipped; its collision lines still show
export function placedArtOf(art: StageArt[], urlOf: (file: string) => string | null): PlacedArt[] {
  return art.flatMap((piece) => {
    try {
      const url = urlOf(piece.file)

      return url ? [{ ...piece, url }] : []
    } catch {
      return []
    }
  })
}

export async function fetchMapFile(replay: Replay, signal: AbortSignal): Promise<MapArtAssets> {
  const url = replay.assetUrl(replay.manifest.map.layout)
  const response = await fetch(url, { signal })

  if (!response.ok) {
    throw new Error(`load map file ${url}: HTTP ${response.status}`)
  }

  const parsed = mapArtAssetsSchema.safeParse(await response.json())

  if (!parsed.success) {
    throw new Error(`read map file ${url}: ${parsed.error.message}`)
  }

  return parsed.data
}

export function placedArtFor(art: StageArt[], replay: Replay, mapFile: MapArtAssets): PlacedArt[] {
  return placedArtOf(art, (file) => mapArtUrl(replay, mapFile, file))
}
