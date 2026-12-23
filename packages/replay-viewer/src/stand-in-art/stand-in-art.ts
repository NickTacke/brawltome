// an art adapter that plays a match before its art is drawn: the map, and each player as their legend's portrait in
// their colour at the place the timeline records. the level is the art's own, so its platforms move as they will
// once the art has the match. of the objects only the weapons are shown, as the game's badges; effects are left out
import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'
import type { ObjectDrawing, PlayerDrawing, ViewerArt } from '../art-adapter'
import { animateStage } from '../brawltome-art/animate-stage'
import type { ArtFetch } from '../brawltome-art/art-options'
import { drawBubbleRing } from '../brawltome-art/bubble-ring'
import { imageAt } from '../brawltome-art/load-image'
import type { StageArt } from '../brawltome-art/stage-art'
import { isStageDrawn, noStageArt, releaseStageArt } from '../brawltome-art/stage-art'
import type { FightSigns } from './fight-signs'
import { fightSigns, noFightSigns } from './fight-signs'
import { drawPortrait } from './portrait'
import type { StandInManifest, StandInMap } from './stand-in-stage'
import { drawStandInStage, loadStandInStage } from './stand-in-stage'
import type { WeaponPictureUrls } from './weapon-pictures'
import { loadWeaponPictures, weaponOfObject } from './weapon-pictures'

export type StandInPlayer = { slot: number; portraitUrl?: string | null }

export type StandInOptions = {
  players: StandInPlayer[]
  map?: StandInMap | null
  // the match's stored art, whose manifest names the map file when the answer doesn't
  art?: StandInManifest | null
  // the map's background, for a match whose map file isn't known
  pictureUrl?: string | null
  // the weapon badges, by the weapon's game name; without them a portrait holds nothing
  weaponPictures?: WeaponPictureUrls | null
  fetch?: ArtFetch
  // the match starts without a picture that takes longer than this, and shows it when it comes
  waitForPicturesMs?: number
}

const defaultWaitForPicturesMs = 2500
const lyingWeaponSize = 64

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

export function standInArt(options: StandInOptions): ViewerArt {
  const get = options.fetch ?? fetch
  const listeners = new Set<() => void>()
  let portraits = new Map<number, ImageBitmap>()
  let weapons = new Map<string, CanvasImageSource>()
  let stage: StageArt = noStageArt
  let signs: FightSigns = noFightSigns
  // the pictures being loaded, while some of them are still on their way
  let coming: object | null = null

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

  // a stage whose animated background fails stays the still one it was
  const animate = async (loaded: StageArt, timeline: ReplayTimelineInput, signal: AbortSignal) => {
    const playerCount = timeline.positions.slots.length
    const options = { playerCount, stepMs: stepMsOf(timeline), get, signal }

    if (await animateStage(loaded, options).catch(() => false)) {
      redraw()
    }
  }

  const loadStage = async (timeline: ReplayTimelineInput, signal: AbortSignal) => {
    const stepMs = stepMsOf(timeline)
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

    // the match doesn't wait for it
    void animate(loaded, timeline, signal)
  }

  const preload = async (timeline: ReplayTimelineInput, signal: AbortSignal) => {
    const loading = new Map<number, ImageBitmap>()
    const badges = new Map<string, CanvasImageSource>()

    portraits = loading
    weapons = badges
    stage = noStageArt
    signs = fightSigns(timeline)
    releaseOnAbort(loading, signal)
    signal.addEventListener('abort', () => badges.clear())

    const pictures = [
      loadStage(timeline, signal),
      ...options.players.map((player) => loadPortrait(player, loading, signal)),
      loadWeaponPictures(options.weaponPictures ?? {}, badges, { get, signal, onLoaded: redraw }),
    ]

    const settled = Promise.allSettled(pictures).then(() => {
      if (coming === loading) {
        coming = null
      }
    })

    coming = loading
    await within(settled, options.waitForPicturesMs ?? defaultWaitForPicturesMs, signal)
    signal.throwIfAborted()
  }

  const drawPlayer = (ctx: CanvasRenderingContext2D, drawing: PlayerDrawing) => {
    const pictures = { portrait: portraits.get(drawing.slot), weapon: weapons.get(drawing.weapon) }

    drawPortrait(ctx, drawing, pictures, { hit: signs.hitOf(drawing.slot, drawing.step) })
  }

  // a weapon that lies on the level or flies through it, where the game has it
  const drawObject = (ctx: CanvasRenderingContext2D, drawing: ObjectDrawing) => {
    const badge = weapons.get(weaponOfObject(drawing.className) ?? '')

    if (badge) {
      const [, , , , x, y] = drawing.matrix

      ctx.globalAlpha = drawing.alpha
      ctx.drawImage(badge, x - lyingWeaponSize / 2, y - lyingWeaponSize, lyingWeaponSize, lyingWeaponSize)
    }
  }

  return {
    preload,
    drawStage: (ctx, drawing) => drawStandInStage(ctx, stage, drawing),
    hasStage: () => isStageDrawn(stage),
    arePicturesComing: () => coming !== null,
    drawPlayer,
    drawObject,
    drawBubble: drawBubbleRing,
    subscribe: (onChange) => {
      listeners.add(onChange)

      return () => {
        listeners.delete(onChange)
      }
    },
  }
}
