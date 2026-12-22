// an art adapter that plays a match before its art is drawn: the map, and each player as their legend's portrait in
// their colour at the place the timeline records. the level is the art's own, so its platforms move as they will
// once the art has the match. objects and effects are left out
import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'
import type { ArtAdapter } from '../art-adapter'
import type { ArtFetch } from '../brawltome-art/art-options'
import { drawBubbleRing } from '../brawltome-art/bubble-ring'
import type { StageArt } from '../brawltome-art/stage-art'
import { imageAt, noStageArt, releaseStageArt } from '../brawltome-art/stage-art'
import { drawPortrait } from './portrait'
import type { StandInManifest, StandInMap } from './stand-in-stage'
import { drawStandInStage, loadStandInStage } from './stand-in-stage'

export type StandInPlayer = { slot: number; portraitUrl?: string | null }

export type StandInOptions = {
  players: StandInPlayer[]
  map?: StandInMap | null
  // the match's stored art, whose manifest names the map file when the answer doesn't
  art?: StandInManifest | null
  // the map's background, for a match whose map file isn't known
  pictureUrl?: string | null
  fetch?: ArtFetch
  // the match starts without a picture that takes longer than this, and shows it when it comes
  waitForPicturesMs?: number
}

const defaultWaitForPicturesMs = 2500

function within(work: Promise<unknown>, waitMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, waitMs)

    const finish = () => {
      clearTimeout(timer)
      resolve()
    }

    signal.addEventListener('abort', finish, { once: true })
    void work.then(finish, finish)
  })
}

function releaseOnAbort(loading: Map<number, ImageBitmap>, signal: AbortSignal): void {
  signal.addEventListener('abort', () => {
    for (const image of loading.values()) {
      image.close()
    }

    loading.clear()
  })
}

export function standInArt(options: StandInOptions): ArtAdapter {
  const get = options.fetch ?? fetch
  const listeners = new Set<() => void>()
  let portraits = new Map<number, ImageBitmap>()
  let stage: StageArt = noStageArt

  const redraw = () => {
    for (const listener of listeners) {
      listener()
    }
  }

  // a portrait that fails leaves the player's colour, which is enough to follow them by
  const loadPortrait = async (player: StandInPlayer, into: Map<number, ImageBitmap>, signal: AbortSignal) => {
    if (!player.portraitUrl) {
      return
    }

    const image = await imageAt(player.portraitUrl, get, signal).catch(() => undefined)

    if (image) {
      into.set(player.slot, image)
      redraw()
    }
  }

  const loadStage = async (stepMs: number, signal: AbortSignal) => {
    const source = { map: options.map, art: options.art, pictureUrl: options.pictureUrl, stepMs }
    const loaded = await loadStandInStage(source, get, signal)

    if (signal.aborted) {
      releaseStageArt(loaded)

      return
    }

    stage = loaded
    redraw()

    // a match the viewer has left gives its pictures back
    signal.addEventListener('abort', () => {
      releaseStageArt(loaded)

      if (stage === loaded) {
        stage = noStageArt
      }
    })
  }

  const preload = async (timeline: ReplayTimelineInput, signal: AbortSignal) => {
    const loading = new Map<number, ImageBitmap>()

    portraits = loading
    stage = noStageArt
    releaseOnAbort(loading, signal)

    const pictures = [
      loadStage(stepMsOf(timeline), signal),
      ...options.players.map((player) => loadPortrait(player, loading, signal)),
    ]

    await within(Promise.allSettled(pictures), options.waitForPicturesMs ?? defaultWaitForPicturesMs, signal)
    signal.throwIfAborted()
  }

  return {
    preload,
    drawStage: (ctx, drawing) => drawStandInStage(ctx, stage, drawing),
    drawPlayer: (ctx, drawing) => drawPortrait(ctx, drawing, portraits.get(drawing.slot)),
    drawBubble: drawBubbleRing,
    subscribe: (onChange) => {
      listeners.add(onChange)

      return () => {
        listeners.delete(onChange)
      }
    },
  }
}
