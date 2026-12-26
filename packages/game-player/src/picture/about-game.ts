import type { AboutGame, Look } from '@brawltome/game-core'
import { readAbout } from '@brawltome/game-core/internal'
import type { Rect } from '@brawltome/replay-core'
import { fetchJson } from '../fetch-json'
import { GAME_FILES, gameFileUrl } from '../game/game-files'

// what is read of the art's manifest
export type ArtNames = {
  cameraBounds: Rect
  animations: Array<[string, string]>
  objectAnimations: Array<[string, string]>
  // the ways an object is drawn, in the order the art numbers them
  objectLooks: NonNullable<Look['objectLooks']>
  // the size of every file of the art, by its path
  bytes: Record<string, number>
}

function isArtNames(value: unknown): value is ArtNames {
  return (
    typeof value === 'object' &&
    value !== null &&
    ['cameraBounds', 'objectAnimations', 'objectLooks', 'bytes'].every((key) => key in value)
  )
}

export async function loadAbout(gameUrl: string): Promise<AboutGame> {
  const url = gameFileUrl(gameUrl, GAME_FILES.about)

  return readAbout(await fetchJson(url))
}

export async function loadArtNames(manifestUrl: string): Promise<ArtNames> {
  const names = await fetchJson(manifestUrl)

  if (!isArtNames(names)) {
    throw new Error(`${manifestUrl} is no art manifest`)
  }

  return names
}
