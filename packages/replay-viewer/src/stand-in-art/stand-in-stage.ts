// the level before a match's art is drawn: the map's own file when the answer names it, which draws the level as the
// art will, else the map's picture behind the level's lines
import type { StageDrawing } from '../art-adapter'
import type { ArtFetch } from '../brawltome-art/art-options'
import type { Backdrop } from '../brawltome-art/backdrop'
import { imageAt } from '../brawltome-art/load-image'
import { isRecord } from '../brawltome-art/shape'
import type { StageArt } from '../brawltome-art/stage-art'
import { drawStageArt, isStageDrawn, loadStageArt, noStageArt } from '../brawltome-art/stage-art'
import { drawCollisions } from '../draw/draw-stage-lines'

export type StandInMap = { url: string; baseUrl: string }

// art that is stored but not loaded yet; its manifest names the map file
export type StandInManifest = { manifestUrl: string; baseUrl: string }

export type StandInStageSource = {
  map: StandInMap | null | undefined
  // read for the map file when the answer names none
  art?: StandInManifest | null
  pictureUrl: string | null | undefined
  // the length of a step of the match, which the map file's platforms move by
  stepMs: number
}

// a folder, so a baseUrl written without its trailing slash keeps its last part
function storeRootOf(baseUrl: string): URL {
  const root = new URL(baseUrl, globalThis.location?.href)

  if (!root.pathname.endsWith('/')) {
    root.pathname = `${root.pathname}/`
  }

  return root
}

function assetUrlIn(baseUrl: string): (path: string) => string {
  const root = storeRootOf(baseUrl)

  return (path) => {
    const url = new URL(path, root)

    if (!url.href.startsWith(root.href)) {
      throw new Error(`stand-in art: ${path} is outside the art store at ${root.href}`)
    }

    return url.href
  }
}

async function pictureStage(url: string, get: ArtFetch, signal: AbortSignal): Promise<StageArt> {
  const image = await imageAt(url, get, signal)

  return { background: { image, width: image.width, height: image.height }, pieces: [], missing: [] }
}

async function mapStage(map: StandInMap, stepMs: number, get: ArtFetch, signal: AbortSignal): Promise<StageArt> {
  const source = { assetUrl: assetUrlIn(map.baseUrl), mapPath: map.url, background: undefined, stepMs }

  return loadStageArt(source, get, signal)
}

async function mapIn(art: StandInManifest, get: ArtFetch, signal: AbortSignal): Promise<StandInMap | null> {
  const response = await get(art.manifestUrl, { signal })
  const manifest: unknown = response.ok ? await response.json() : null
  const map = isRecord(manifest) ? manifest.map : null
  const layout = isRecord(map) ? map.layout : null

  return typeof layout === 'string' ? { url: layout, baseUrl: art.baseUrl } : null
}

async function mapOf(source: StandInStageSource, get: ArtFetch, signal: AbortSignal): Promise<StandInMap | null> {
  if (source.map || !source.art) {
    return source.map ?? null
  }

  return mapIn(source.art, get, signal).catch(() => null)
}

// loadStandInStage never rejects for a file that fails: the match then plays over what did arrive
export async function loadStandInStage(
  source: StandInStageSource,
  get: ArtFetch,
  signal: AbortSignal,
): Promise<StageArt> {
  const map = await mapOf(source, get, signal)

  if (map) {
    const stage = await mapStage(map, source.stepMs, get, signal).catch(() => noStageArt)

    if (isStageDrawn(stage)) {
      return stage
    }
  }

  signal.throwIfAborted()

  if (source.pictureUrl) {
    return pictureStage(source.pictureUrl, get, signal).catch(() => noStageArt)
  }

  return noStageArt
}

const linesAlpha = 0.55

// a level without its platform art still shows where the ground is
export function drawStandInStage(
  ctx: CanvasRenderingContext2D,
  stage: StageArt,
  frame: StageDrawing,
  backdrop?: Backdrop,
): void {
  if (isStageDrawn(stage)) {
    drawStageArt(ctx, stage, frame, backdrop)
  }

  if (stage.pieces.length > 0 || !frame.stage) {
    return
  }

  ctx.setTransform(...frame.levelToCanvas)
  ctx.globalAlpha = linesAlpha
  drawCollisions(ctx, frame.stage, frame.step, frame.scale)
}
