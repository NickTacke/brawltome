// an art adapter that draws a match with BrawlTome's own art: the real legends in their skins, the game's objects and
// effects, and the level. it reads the art store the replay api's art endpoint points at.
//
// @brawltome/replay-art is private and ships inside this bundle, so nothing it exports may reach this package's
// declarations: the types below name it only where they are not exported

import type { Replay } from '@brawltome/replay-art'
import { drawObject, drawPlayer, isReady, loadReplay } from '@brawltome/replay-art'
import type { AnimationName, Matrix, ReplayTimelineInput } from '@brawltome/replay-core'
import type { ArtAdapter, BubbleDrawing, ObjectDrawing, PlayerDrawing } from '../art-adapter'
import { plainArt } from '../plain-art/plain-art'
import type { BrawltomeArtOptions } from './art-options'
import type { ArtAnimations } from './poses'
import { animationKey, artAnimations, bubblePoseOf, objectLooksOf, objectPoseOf, playerPoseOf } from './poses'
import type { StageArt } from './stage-art'
import { drawStageArt, isStageDrawn, loadStageArt, noStageArt } from './stage-art'

type LoadedArt = {
  replay: Replay
  playerAnimations: ArtAnimations
  objectAnimations: ArtAnimations
  objectLooks: Array<number | null>
  // true once the rest of the art has settled: from then on, art that is missing is art that never arrives
  isDone: boolean
}

// leaving a match aborts what it still loads, which is nothing to report
const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

// the viewer hands each draw call a canvas already in level units, so the canvas's own transform is the matrix
// replay-art takes
function levelToCanvas(ctx: CanvasRenderingContext2D): Matrix {
  const transform = ctx.getTransform()

  return [transform.a, transform.b, transform.c, transform.d, transform.e, transform.f]
}

// redraws are coalesced to one a frame: the loader reports progress for every file of the match
function redraws() {
  const listeners = new Set<() => void>()
  let isQueued = false

  const run = () => {
    isQueued = false

    for (const listener of listeners) {
      listener()
    }
  }

  const listen = (onChange: () => void) => {
    listeners.add(onChange)

    return () => {
      listeners.delete(onChange)
    }
  }

  const notify = () => {
    if (isQueued || listeners.size === 0) {
      return
    }

    isQueued = true
    requestAnimationFrame(run)
  }

  return { listen, notify }
}

// the match plays from its first seconds while the rest of the art loads. once that settles the art is as complete as
// it will ever be, which is what lets a draw call stop waiting; a failure there happens after preload resolved, so
// the viewer's own onError never hears of it
function watchTheRest(art: LoadedArt, options: BrawltomeArtOptions, signal: AbortSignal, onChange: () => void): void {
  const done = () => {
    art.isDone = true
    onChange()
  }

  art.replay.loaded.then(done, (error: unknown) => {
    done()

    if (!signal.aborted && !isAbort(error)) {
      options.onError?.(new Error(`load the rest of the art at ${options.manifestUrl}`, { cause: error }))
    }
  })
}

// loadArt resolves once the match's first seconds can be drawn; the rest keeps loading and onChange asks for the
// frame to be drawn again as it arrives
async function loadArt(
  options: BrawltomeArtOptions,
  timeline: ReplayTimelineInput,
  signal: AbortSignal,
  onChange: () => void,
): Promise<LoadedArt> {
  const replay = await loadReplay(options.manifestUrl, {
    baseUrl: options.baseUrl,
    signal,
    fetch: options.fetch,
    onProgress: (progress) => {
      options.onProgress?.(progress)
      onChange()
    },
    // a player whose art fails is drawn plain from then on, and the replay still loads, so this is the only word of it
    onMissing: (slot, error) => {
      if (!signal.aborted && !isAbort(error)) {
        options.onError?.(new Error(`load the art of player ${slot} at ${options.manifestUrl}`, { cause: error }))
      }
    },
  })

  const art: LoadedArt = {
    replay,
    playerAnimations: artAnimations(replay.manifest.animations),
    objectAnimations: artAnimations(replay.manifest.objectAnimations),
    objectLooks: objectLooksOf(timeline),
    isDone: false,
  }

  watchTheRest(art, options, signal, onChange)

  return art
}

// every player draws from a pack of their own, and the viewer asks for one count per animation: the first player
// whose pack has it answers, as only the legend that plays an animation carries it
function playerFrameCount(art: LoadedArt, index: number): number | undefined {
  for (const player of art.replay.players.values()) {
    if (player.animations.has(index)) {
      return player.animations.frameCount(index)
    }
  }

  return undefined
}

// frameCountOf is how many frames an animation has, or undefined while no pack that draws it has loaded: the viewer
// then lets the frame run on, as it does for an animation it has no name for
function frameCountOf(art: LoadedArt, animation: AnimationName, kind: 'player' | 'object'): number | undefined {
  const key = animationKey(animation)

  if (kind === 'player') {
    const index = art.playerAnimations.byName.get(key)

    return index === undefined ? undefined : playerFrameCount(art, index)
  }

  const index = art.objectAnimations.byName.get(key)
  const objects = art.replay.objects

  return index === undefined || !objects?.animations.has(index) ? undefined : objects.animations.frameCount(index)
}

// the plain figure stands in and counts as drawn, so the clock has nothing left to wait for
function drawPlain(ctx: CanvasRenderingContext2D, drawing: PlayerDrawing, fallback: ArtAdapter): boolean {
  fallback.drawPlayer(ctx, drawing)

  return true
}

// a slot the match has no art for draws as a plain figure, and so does one still missing art once the rest has
// finished loading: holding the clock would hold it for art that is never coming, and drawing nothing would leave
// that player out of the match for good
function drawLegend(
  ctx: CanvasRenderingContext2D,
  art: LoadedArt,
  drawing: PlayerDrawing,
  fallback: ArtAdapter,
): boolean {
  const player = art.replay.players.get(String(drawing.slot))

  if (!player || player.missing) {
    return drawPlain(ctx, drawing, fallback)
  }

  const isDrawn = drawPlayer(ctx, art.replay, player, playerPoseOf(drawing, art.playerAnimations), levelToCanvas(ctx))

  if (isDrawn) {
    return true
  }

  return art.isDone ? drawPlain(ctx, drawing, fallback) : false
}

function drawGameObject(
  ctx: CanvasRenderingContext2D,
  art: LoadedArt | undefined,
  drawing: ObjectDrawing,
  fallback: ArtAdapter,
): boolean | void {
  if (!art?.replay.objects) {
    return fallback.drawObject?.(ctx, drawing)
  }

  const pose = objectPoseOf(drawing, art.objectAnimations, art.objectLooks)
  const isDrawn = drawObject(ctx, art.replay, pose, levelToCanvas(ctx))

  // an object whose art never arrives is left out of the match, rather than the match waiting on it
  return isDrawn || art.isDone
}

// the game draws no second view of a player out of view: it moves their own sprite into the bubble and draws the
// bubble's art over it. bubbleArtOf is that art's animation while it can be drawn whole; an export made before the
// art existed has none, and until its sheet arrives the plain ring is drawn under the player instead
function bubbleArtOf(art: LoadedArt | undefined): number | undefined {
  const animationIndex = art?.replay.manifest.offscreenBubble
  const objects = art?.replay.objects

  if (!art || !objects || animationIndex === undefined) {
    return undefined
  }

  return isReady(art.replay, objects, animationIndex, '-') ? animationIndex : undefined
}

function drawBubbleUnder(
  ctx: CanvasRenderingContext2D,
  art: LoadedArt | undefined,
  drawing: BubbleDrawing,
  fallback: ArtAdapter,
): void {
  if (bubbleArtOf(art) === undefined) {
    fallback.drawBubble?.(ctx, drawing)
  }
}

function drawBubbleOver(ctx: CanvasRenderingContext2D, art: LoadedArt | undefined, drawing: BubbleDrawing): void {
  const animationIndex = bubbleArtOf(art)

  if (art && animationIndex !== undefined) {
    drawObject(ctx, art.replay, bubblePoseOf(drawing, animationIndex), levelToCanvas(ctx))
  }
}

function stageSourceOf(replay: Replay) {
  return { assetUrl: replay.assetUrl, mapPath: replay.manifest.map.layout, background: replay.manifest.background }
}

// brawltomeArt draws a match with the art BrawlTome drew for it. manifestUrl and baseUrl come from the parse's art
// endpoint, once its state is ready. a load that fails rejects preload, which the viewer passes to onError, and
// playback goes on with the plain art in its place
export function brawltomeArt(options: BrawltomeArtOptions): ArtAdapter {
  const fallback = plainArt()
  const changes = redraws()
  let art: LoadedArt | undefined
  let stage: StageArt = noStageArt

  const preload = async (timeline: ReplayTimelineInput, signal: AbortSignal) => {
    // a second match starts from nothing, so one whose art fails plays plain instead of in the last match's art
    art = undefined
    stage = noStageArt

    art = await loadArt(options, timeline, signal, changes.notify)
    changes.notify()

    // the level loads after the players, so a map file that fails still leaves a match that plays
    stage = await loadStageArt(stageSourceOf(art.replay), options.fetch ?? fetch, signal)
    changes.notify()
  }

  return {
    preload,
    frameCount: (animation, kind) => (art ? frameCountOf(art, animation, kind) : undefined),
    drawStage: (ctx, drawing) =>
      isStageDrawn(stage) ? drawStageArt(ctx, stage, drawing) : fallback.drawStage?.(ctx, drawing),
    drawPlayer: (ctx, drawing) => (art ? drawLegend(ctx, art, drawing, fallback) : fallback.drawPlayer(ctx, drawing)),
    drawObject: (ctx, drawing) => drawGameObject(ctx, art, drawing, fallback),
    drawBubble: (ctx, drawing) => drawBubbleUnder(ctx, art, drawing, fallback),
    drawBubbleCover: (ctx, drawing) => drawBubbleOver(ctx, art, drawing),
    subscribe: changes.listen,
  }
}
