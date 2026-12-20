import type { StageArt } from '@brawltome/contracts'
import type { Replay } from '@brawltome/replay-player'
import { useEffect, useMemo, useState } from 'react'
import type { MapArtAssets, PlacedArt } from './map-art'
import { fetchMapFile, placedArtFor } from './map-art'

// one list, so the still stage isn't handed a new one every frame
const noArt: PlacedArt[] = []

/**
 * The stage's platform art, once the replay's art and its map file have loaded. Without them, or for a map file the
 * export wrote before it carried platform art, there is none and the stage keeps its collision lines alone.
 */
export function useMapArt(replay: Replay | null, art: StageArt[]): PlacedArt[] {
  // kept with the replay it was read for, so another replay has no map file until its own is in
  const [loaded, setLoaded] = useState<{ replay: Replay; mapFile: MapArtAssets } | null>(null)
  const mapFile = loaded?.replay === replay ? loaded.mapFile : null

  useEffect(() => {
    if (!replay) {
      return
    }

    const controller = new AbortController()

    fetchMapFile(replay, controller.signal)
      .then((read) => {
        if (!controller.signal.aborted) {
          setLoaded({ replay, mapFile: read })
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error('load the map file for its platform art:', error)
        }
      })

    return () => controller.abort()
  }, [replay])

  return useMemo(() => (replay && mapFile ? placedArtFor(art, replay, mapFile) : noArt), [replay, mapFile, art])
}
