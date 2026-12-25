// an art adapter that draws a match with BrawlTome's own art: the real legends in their skins, the game's objects and
// effects, and the level. it reads the art store the replay api's art endpoint points at.
//
// @brawltome/replay-art is private and ships inside this bundle, so nothing it exports may reach this package's
// declarations: the types below name it only where they are not exported

import type { PlayerAssets, Replay } from '@brawltome/replay-art'
import { drawObject, drawPlayer, isReady, loadReplay } from '@brawltome/replay-art'
import type { AnimationName, Matrix, ReplayTimelineInput } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'
import type {
  ArtAdapter,
  BubbleDrawing,
  ObjectDrawing,
  PlayerDrawing,
  SidekickDrawing,
  ViewerArt,
} from '../art-adapter'
import type { BrawltomeArtOptions, WantedAnimations } from './art-options'
import { drawBubbleRing } from './bubble-ring'
import { drawGroundShadow } from './ground-shadow'
import type { LevelBackdrop } from './level-backdrop'
import { backdropAfter } from './level-backdrop'
import type { ArtStandIn, Drawn } from './over-stand-in'
import { drawPlayerStill, playersOver } from './over-stand-in'
import type { ArtAnimations } from './poses'
import {
  animationKey,
  artAnimations,
  bubblePoseOf,
  objectLooksOf,
  objectPoseOf,
  playerPoseOf,
  shownAtFirst,
} from './poses'
import { drawSidekick, hasSidekickArt } from './sidekick'
import type { StageArt, StageSource } from './stage-art'
import {
  drawStageBackground,
  drawStagePieces,
  isStageDrawn,
  loadStageArt,
  noStageArt,
  releaseStageArt,
} from './stage-art'
import { loadStageBackdrop } from './stage-backdrop'

// loadAnimations resolves once every frame of these animations can be drawn. it needs preload to be done
export type OnDemandArt = { loadAnimations: (wanted: WantedAnimations[]) => Promise<void> }

type LoadedArt = {
  replay: Replay
  playerAnimations: ArtAnimations
  objectAnimations: ArtAnimations
  objectLooks: Array<number | null>
  // how the rest of the art went: still loading, all there, or stopped short by a file that failed
  rest: 'loading' | 'whole' | 'broken'
}

// what a load tells while it runs: that the frame is worth drawing again, that the rest of the art stopped short, and
// the players' heads
type LoadHooks = { onChange: () => void } & Pick<ArtStandIn, 'onStoppedShort' | 'onHeads'>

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

    if (isOwed) {
      isOwed = false
      notify()
    }

    return () => {
      listeners.delete(onChange)
    }
  }

  // asked for before anyone listens, a redraw waits for the first listener: the viewer draws its first frame before
  // it listens, and what that frame asked for must not be lost
  let isOwed = false

  const notify = () => {
    if (listeners.size === 0) {
      isOwed = true

      return
    }

    if (isQueued) {
      return
    }

    isQueued = true
    requestAnimationFrame(run)
  }

  return { listen, notify }
}

// the match plays from its first seconds while the rest of the art loads. once that settles a draw call stops
// waiting. a failure there happens after preload resolved, so the viewer's own onError never hears of it
function watchTheRest(art: LoadedArt, options: BrawltomeArtOptions, signal: AbortSignal, hooks: LoadHooks): void {
  const settle = (rest: LoadedArt['rest']) => {
    art.rest = rest
    hooks.onChange()
  }

  art.replay.loaded.then(
    () => settle('whole'),
    (error: unknown) => {
      settle('broken')

      if (!signal.aborted && !isAbort(error)) {
        hooks.onStoppedShort?.()
        options.onError?.(new Error(`load the rest of the art at ${options.manifestUrl}`, { cause: error }))
      }
    },
  )
}

// loadArt resolves once the match's first seconds can be drawn; the rest keeps loading and onChange asks for the
// frame to be drawn again as it arrives
async function loadArt(
  options: BrawltomeArtOptions,
  timeline: ReplayTimelineInput,
  signal: AbortSignal,
  hooks: LoadHooks,
): Promise<LoadedArt> {
  const replay = await loadReplay(options.manifestUrl, {
    baseUrl: options.baseUrl,
    signal,
    fetch: options.fetch,
    isOnDemand: options.isOnDemand,
    ahead: options.isOnDemand ? undefined : ({ animations }) => shownAtFirst(timeline, artAnimations(animations)),
    onProgress: (progress) => {
      options.onProgress?.(progress)
      hooks.onChange()
    },
    onPortraits: (portraits) => {
      if (!signal.aborted) {
        hooks.onHeads?.(new Map([...portraits].map(([slot, portrait]) => [Number(slot), portrait])))
      }
    },
    // a player whose art fails is left out from then on, and the replay still loads, so this is the only word of it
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
    rest: 'loading',
  }

  watchTheRest(art, options, signal, hooks)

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

// whether what an undrawn pose needs may still arrive. an animation that isn't in the packs once they are all in never
// will, however much else is still loading
function isStillComing(
  art: LoadedArt,
  drawable: Pick<PlayerAssets, 'animations' | 'hasAllAnimations'>,
  animationIndex: number,
): boolean {
  return art.rest === 'loading' && !(drawable.hasAllAnimations && !drawable.animations.has(animationIndex))
}

function drawLegend(ctx: CanvasRenderingContext2D, art: LoadedArt, drawing: PlayerDrawing): Drawn {
  const player = art.replay.players.get(String(drawing.slot))

  if (!player || player.missing) {
    return 'no-art'
  }

  const pose = playerPoseOf(drawing, art.playerAnimations)

  if (drawPlayer(ctx, art.replay, player, pose, levelToCanvas(ctx))) {
    return 'drawn'
  }

  if (isStillComing(art, player, pose.animationIndex)) {
    return 'coming'
  }

  // a load that stopped short never brings the sheets it had left, so a pose the legend's packs do have is one that
  // never arrives. after a whole load nothing is lost: the art has no drawing for this step, or the browser took
  // the sheets away and they are being loaded again
  return art.rest === 'broken' && player.animations.has(pose.animationIndex) ? 'never' : 'nothing'
}

// a player whose art is still on its way holds the clock, and one whose art never comes is left out, since holding
// the clock for them would hold it for good
function drawLegendOrWait(ctx: CanvasRenderingContext2D, art: LoadedArt | undefined, drawing: PlayerDrawing): boolean {
  return art ? drawLegend(ctx, art, drawing) !== 'coming' : false
}

function drawGameObject(ctx: CanvasRenderingContext2D, art: LoadedArt | undefined, drawing: ObjectDrawing): boolean {
  const objects = art?.replay.objects

  if (!art || !objects) {
    return true
  }

  const pose = objectPoseOf(drawing, art.objectAnimations, art.objectLooks)
  const isDrawn = drawObject(ctx, art.replay, pose, levelToCanvas(ctx))

  // an object whose art never arrives is left out of the match, rather than the match waiting on it
  return isDrawn || !isStillComing(art, objects, pose.animationIndex)
}

// one whose art never arrives is left out, as an object is, and so is every one of a match drawn without them
function drawSidekickOrWait(ctx: CanvasRenderingContext2D, art: LoadedArt | undefined, drawing: SidekickDrawing) {
  if (!art?.replay.objects || !hasSidekickArt(art.objectAnimations, drawing)) {
    return true
  }

  return drawSidekick(ctx, art.replay, art.objectAnimations, drawing, levelToCanvas(ctx)) || art.rest !== 'loading'
}

// the game draws no second view of a player out of view: it moves their own sprite into the bubble and draws the
// bubble's art over it. bubbleArtOf is that art's animation while it can be drawn whole; an export made before the
// art existed has none, and until its sheet arrives a ring is drawn under the player instead
function bubbleArtOf(art: LoadedArt | undefined): number | undefined {
  const animationIndex = art?.replay.manifest.offscreenBubble
  const objects = art?.replay.objects

  if (!art || !objects || animationIndex === undefined) {
    return undefined
  }

  return isReady(art.replay, objects, animationIndex, '-') ? animationIndex : undefined
}

function drawBubbleUnder(ctx: CanvasRenderingContext2D, art: LoadedArt | undefined, drawing: BubbleDrawing): void {
  if (bubbleArtOf(art) === undefined) {
    drawBubbleRing(ctx, drawing)
  }
}

function drawBubbleOver(ctx: CanvasRenderingContext2D, art: LoadedArt | undefined, drawing: BubbleDrawing): void {
  const animationIndex = bubbleArtOf(art)

  if (art && animationIndex !== undefined) {
    drawObject(ctx, art.replay, bubblePoseOf(drawing, animationIndex), levelToCanvas(ctx))
  }
}

function stageSourceOf(replay: Replay, stepMs: number): StageSource {
  const { map, background } = replay.manifest

  return { assetUrl: replay.assetUrl, mapPath: map.layout, background, stepMs }
}

// the level's art, or none when it fails: the players still play over the viewer's background, and the failure goes
// to onError. so does a level that is drawn without some of its images
async function loadStage(
  source: StageSource,
  options: BrawltomeArtOptions,
  signal: AbortSignal,
  onStoppedShort: LoadHooks['onStoppedShort'],
): Promise<StageArt> {
  try {
    const stage = await loadStageArt(source, options.fetch ?? fetch, signal)

    if (stage.missing.length > 0) {
      onStoppedShort?.()
      options.onError?.(new Error(`load the level of ${options.manifestUrl}: no ${stage.missing.join(', ')}`))
    }

    return stage
  } catch (error) {
    if (signal.aborted || isAbort(error)) {
      throw error
    }

    onStoppedShort?.()
    options.onError?.(new Error(`load the level of ${options.manifestUrl}`, { cause: error }))

    return noStageArt
  }
}

// the level stays still until its backdrop is there, and when that is broken or fails to load
async function animate(
  backdrop: LevelBackdrop,
  stage: StageArt,
  timeline: ReplayTimelineInput,
  options: BrawltomeArtOptions,
  signal: AbortSignal,
): Promise<void> {
  const playerCount = timeline.positions.slots.length
  const get = options.fetch ?? fetch

  try {
    await backdrop.follow((until) => loadStageBackdrop(stage, { playerCount, get, signal: until }), signal)
  } catch (error) {
    if (!signal.aborted && !isAbort(error)) {
      options.onError?.(new Error(`load the animated background of ${options.manifestUrl}`, { cause: error }))
    }
  }
}

// brawltomeArt draws a match with the art BrawlTome drew for it, from the manifest the replay's answer names. until
// the level arrives the stage is left to the viewer's background. a load that fails rejects preload, which the
// viewer passes to onError
export function brawltomeArt(options: BrawltomeArtOptions): ArtAdapter & OnDemandArt {
  return artOver(undefined, options)
}

// the same art with a stand-in behind it, which draws the players it has nothing for. told that the stand-in played the
// match first (takeOver), it never makes that match wait for a sheet
export function brawltomeArtOver(standIn: ArtStandIn, options: BrawltomeArtOptions): ViewerArt {
  return artOver(standIn, options)
}

function artOver(standIn: ArtStandIn | undefined, options: BrawltomeArtOptions): ViewerArt & OnDemandArt {
  const changes = redraws()
  const players = standIn ? playersOver(standIn, changes.notify) : undefined
  let art: LoadedArt | undefined
  let stage: StageArt = noStageArt
  const backdrop = backdropAfter(standIn?.art.backdrop)

  const preload = async (timeline: ReplayTimelineInput, signal: AbortSignal) => {
    // a second match starts from nothing, so one whose art fails is never drawn in the last match's art
    art = undefined
    stage = noStageArt
    players?.reset()

    art = await loadArt(options, timeline, signal, {
      onChange: () => {
        players?.noteArrival()
        changes.notify()
      },
      onStoppedShort: standIn?.onStoppedShort,
      onHeads: standIn?.onHeads,
    })

    changes.notify()

    // the level loads after the players, so a map file that fails still leaves a match that plays
    const source = stageSourceOf(art.replay, stepMsOf(timeline))
    const loaded = await loadStage(source, options, signal, standIn?.onStoppedShort)

    stage = loaded
    changes.notify()

    // a match the viewer has left gives its level back
    signal.addEventListener('abort', () => {
      releaseStageArt(loaded)

      if (stage === loaded) {
        stage = noStageArt
      }
    })

    void animate(backdrop, loaded, timeline, options, signal).then(changes.notify)
  }

  const legendOf = (ctx: CanvasRenderingContext2D) => {
    const loaded = art

    return (pose: PlayerDrawing) => (loaded ? drawLegend(ctx, loaded, pose) : 'coming')
  }

  const shared: ArtAdapter & OnDemandArt = {
    loadAnimations: async (wanted) => art?.replay.loadAnimations(wanted),
    drawPlayer: (ctx, drawing) => drawLegendOrWait(ctx, art, drawing),
    frameCount: (animation, kind) => (art ? frameCountOf(art, animation, kind) : undefined),
    drawBackground: (ctx, drawing) => drawStageBackground(ctx, stage, drawing, backdrop.shown()),
    drawStage: (ctx, drawing) => drawStagePieces(ctx, stage, drawing, backdrop.shown()),
    drawShadow: (ctx, drawing) => (isStageDrawn(stage) ? drawGroundShadow(ctx, drawing) : undefined),
    drawObject: (ctx, drawing) => drawGameObject(ctx, art, drawing),
    drawSidekick: (ctx, drawing) => drawSidekickOrWait(ctx, art, drawing),
    drawBubble: (ctx, drawing) => drawBubbleUnder(ctx, art, drawing),
    drawBubbleCover: (ctx, drawing) => drawBubbleOver(ctx, art, drawing),
    subscribe: changes.listen,
  }

  const level = { hasStage: () => isStageDrawn(stage), arePicturesComing: backdrop.isComing }

  if (!standIn || !players) {
    return { ...shared, ...level, preload }
  }

  return {
    ...shared,
    ...level,
    preload,
    drawPlayer: (ctx, drawing) => players.draw(ctx, drawing, legendOf(ctx)),
    // an object whose art is on its way is left out for now: the match waits for its players alone
    drawObject: (ctx, drawing) => {
      drawGameObject(ctx, art, drawing)

      return true
    },
    drawSidekick: (ctx, drawing) => {
      drawSidekickOrWait(ctx, art, drawing)

      return true
    },
    takeOver: players.takeOver,
    forStills: { ...shared, drawPlayer: (ctx, drawing) => drawPlayerStill(ctx, standIn, drawing, legendOf(ctx)) },
  }
}
