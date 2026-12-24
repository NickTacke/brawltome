import type { Rect } from '@brawltome/replay-core'
import { fetchJson } from '../fetch-json'
import { GAME_FILES, gameFileUrl } from '../game/game-files'

// what a game's address says about itself
export type AboutGame = {
  patch: string
  players: Array<{ slot: number; name: string }>
  // the animation class the first player moves in with each weapon the game has loaded
  weapons: Record<string, string>
}

// what is read of the art's manifest
export type ArtNames = {
  cameraBounds: Rect
  animations: Array<[string, string]>
  objectAnimations: Array<[string, string]>
}

function isAbout(value: unknown): value is AboutGame {
  return typeof value === 'object' && value !== null && 'patch' in value && 'players' in value && 'weapons' in value
}

function isArtNames(value: unknown): value is ArtNames {
  return typeof value === 'object' && value !== null && 'cameraBounds' in value && 'objectAnimations' in value
}

export async function loadAbout(gameUrl: string): Promise<AboutGame> {
  const url = gameFileUrl(gameUrl, GAME_FILES.about)
  const about = await fetchJson(url)

  if (!isAbout(about)) {
    throw new Error(`${url} doesn't say what game it is`)
  }

  return about
}

export async function loadArtNames(manifestUrl: string): Promise<ArtNames> {
  const names = await fetchJson(manifestUrl)

  if (!isArtNames(names)) {
    throw new Error(`${manifestUrl} is no art manifest`)
  }

  return names
}
