import type { StageArt } from '@brawltome/contracts'
import type { MapFile, Replay } from '@brawltome/replay-player'
import { mapArtUrl } from '@brawltome/replay-player'
import { z } from 'zod'

// a platform's art, where the stage box has it, with the image the art store keeps for it
export type PlacedArt = StageArt & { url: string }

// the part of a map file the stage reads: the image of each platform art file
export type MapArtAssets = Pick<MapFile, 'artAssets'>

const mapArtAssetsSchema = z.object({ artAssets: z.record(z.string(), z.string()).optional() })

/**
 * The platforms whose image the art store has, in the layout's order. A piece the export left out, or one whose image
 * would lie outside the store, is skipped: its collision lines still show where it stands.
 */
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

/** The map file the replay was exported with, from the art store; it names the image of each platform. */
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

/** Each platform of the stage with its image, once the map file is in. */
export function placedArtFor(art: StageArt[], replay: Replay, mapFile: MapArtAssets): PlacedArt[] {
  return placedArtOf(art, (file) => mapArtUrl(replay, mapFile, file))
}
