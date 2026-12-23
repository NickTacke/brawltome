// loads what a level animates over its background, for a match where the game does so

import { prefersStill } from '../motion'
import type { ArtFetch } from './art-options'
import type { Backdrop } from './backdrop'
import { loadBackdrop } from './backdrop'
import { readBackdrop } from './backdrop-file'
import type { StageArt } from './stage-art'

// with more players the game shows the still picture
const MOST_PLAYERS = 4

export type StageBackdropOptions = {
  playerCount: number
  stepMs: number
  get: ArtFetch
  signal: AbortSignal
}

// loadStageBackdrop is none for a level that stays still: one without a backdrop or without a picture to draw it over,
// or for whoever asked their system for less motion. a backdrop that is broken or fails to load rejects
export async function loadStageBackdrop(stage: StageArt, options: StageBackdropOptions): Promise<Backdrop | undefined> {
  const { playerCount, stepMs, get, signal } = options

  if (!stage.animated || !stage.background || playerCount > MOST_PLAYERS || prefersStill()) {
    return undefined
  }

  return loadBackdrop(readBackdrop(stage.animated), stepMs, get, signal)
}
