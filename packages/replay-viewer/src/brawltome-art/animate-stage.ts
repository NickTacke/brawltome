// puts the art a level animates over its background into a level that is drawn already

import { prefersStill } from '../motion'
import type { ArtFetch } from './art-options'
import type { LoadedBackdrop } from './backdrop'
import { loadBackdrop } from './backdrop'
import { readBackdrop } from './backdrop-file'
import type { StageArt } from './stage-art'
import { releasePieces } from './stage-pieces'

// with more players the game shows the still picture
const MOST_PLAYERS = 4

export type AnimateOptions = {
  playerCount: number
  stepMs: number
  get: ArtFetch
  signal: AbortSignal
}

function putInto(stage: StageArt, { backdrop, picture, pieces }: LoadedBackdrop): void {
  if (picture && stage.background) {
    stage.background.image.close()
    stage.background = { ...stage.background, image: picture }
  }

  if (pieces) {
    releasePieces(stage.pieces)
    stage.pieces = pieces
  }

  stage.backdrop = backdrop
}

// animateStage says whether the level is animated now. a level whose art is broken or fails to load stays the still
// one it was, and rejects. the picture stays still for whoever asked their system for less motion
export async function animateStage(stage: StageArt, options: AnimateOptions): Promise<boolean> {
  const { playerCount, stepMs, get, signal } = options

  if (!stage.animated || !stage.background || playerCount > MOST_PLAYERS || prefersStill()) {
    return false
  }

  putInto(stage, await loadBackdrop(readBackdrop(stage.animated), stepMs, get, signal))

  return true
}
