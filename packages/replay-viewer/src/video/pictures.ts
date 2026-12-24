import type { Match, Overlays } from '@brawltome/match-drawing'
import type { PortraitPicture } from '../portraits'
import { headUrlsOf, picturesOf } from '../portraits'

export type LoadedPictures = ReadonlyMap<string, ImageBitmap>

export async function loadPictures(match: Match, overlays: Overlays, signal: AbortSignal): Promise<LoadedPictures> {
  const ofPlayers = match.slots.flatMap((slot) => picturesOf(match, slot, 'idle').map(({ url }) => url))
  const urls = overlays.hud || overlays.knockouts ? [...new Set([...headUrlsOf(match, overlays), ...ofPlayers])] : []

  const loaded = await Promise.all(
    urls.map(async (url) => {
      try {
        const response = await fetch(url, { signal })

        return [[url, await createImageBitmap(await response.blob())] as const]
      } catch {
        // a picture that doesn't load is left out, as in the viewer
        return []
      }
    }),
  )

  signal.throwIfAborted()

  return new Map(loaded.flat())
}

export type LoadedPicture = { image: ImageBitmap; place: PortraitPicture['place'] }

// firstLoaded is the picture a portrait shows: the first of its pictures that is there
export function firstLoaded(wanted: PortraitPicture[], pictures: LoadedPictures): LoadedPicture | undefined {
  for (const { url, place } of wanted) {
    const image = pictures.get(url)

    if (image) {
      return { image, place }
    }
  }

  return undefined
}
