// an art adapter that draws a match with BrawlTome's own art: the real legends in their skins, the game's objects and
// effects, and the level. it reads the art store the replay api's art endpoint points at.
//
// @brawltome/replay-player is private and ships inside this bundle, so nothing it exports may reach this package's
// declarations: the types below name it only where they are not exported
import type { AnimationName, Matrix, ReplayTimelineInput } from '@brawltome/replay-core'
import type { Replay } from '@brawltome/replay-player'
import { drawObject, drawPlayer, loadReplay } from '@brawltome/replay-player'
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
}

// the viewer hands each draw call a canvas already in level units, so the canvas's own transform is the matrix
// replay-player takes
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
  })

  // what loads after this is the loader's to report; here it only asks for one more draw, failed or not
  replay.loaded.then(onChange, onChange)

  return {
    replay,
    playerAnimations: artAnimations(replay.manifest.animations),
    objectAnimations: artAnimations(replay.manifest.objectAnimations),
    objectLooks: objectLooksOf(timeline),
  }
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

// a slot the match has no art for, or whose art failed to load, draws as a plain figure. returning false would hold
// the clock for art that is never coming, and drawing nothing would leave that player out of the match for good
function drawLegend(
  ctx: CanvasRenderingContext2D,
  art: LoadedArt,
  drawing: PlayerDrawing,
  fallback: ArtAdapter,
): boolean | void {
  const player = art.replay.players.get(String(drawing.slot))

  if (!player || player.missing) {
    return fallback.drawPlayer(ctx, drawing)
  }

  return drawPlayer(ctx, art.replay, player, playerPoseOf(drawing, art.playerAnimations), levelToCanvas(ctx))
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

  return drawObject(ctx, art.replay, pose, levelToCanvas(ctx))
}

// the game draws no second view of a player out of view: it moves their own sprite into the bubble and draws the
// bubble's art there. an export made before that art existed has none, and the plain ring stands in
function drawBubbleArt(
  ctx: CanvasRenderingContext2D,
  art: LoadedArt | undefined,
  drawing: BubbleDrawing,
  fallback: ArtAdapter,
): void {
  const animationIndex = art?.replay.manifest.offscreenBubble

  if (!art || animationIndex === undefined) {
    fallback.drawBubble?.(ctx, drawing)

    return
  }

  drawObject(ctx, art.replay, bubblePoseOf(drawing, animationIndex), levelToCanvas(ctx))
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

  // the level loads after the players, so a map file that fails still leaves a match that plays
  const preload = async (timeline: ReplayTimelineInput, signal: AbortSignal) => {
    art = await loadArt(options, timeline, signal, changes.notify)
    changes.notify()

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
    drawBubble: (ctx, drawing) => drawBubbleArt(ctx, art, drawing, fallback),
    subscribe: changes.listen,
  }
}
