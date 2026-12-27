import type { Rect } from '@brawltome/replay-core'
import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { stepOfTime, timeOfStep } from '../../viewer/use-viewer-review'
import type { Clip } from '../clips/clip'
import type { MatchReplay } from '../replay/match-replay'
import { fitToBox } from '../replay/stills'
import type { FilmShape } from './camera'
import { filmCamera } from './camera'
import type { FilmPlan } from './pace'
import { isOver, landedAt, planIn, progressOf, tick } from './pace'
import { playing } from './playing'

// a tab that was away, or a slow frame, moves the film on by no more than this
const longestFrameMs = 50
// a hit shows two steps late, once the target is in the pose it knocks them into
const impactMs = 34

export type Film = {
  // what is seen, and a canvas of the same size nobody sees, which every picture is drawn on first
  shown: HTMLCanvasElement
  draft: HTMLCanvasElement
  viewer: ReplayViewerHandle
  replay: MatchReplay
  clip: Clip
  // a picture of its own in place of the film's camera, for a film that plays in a picture that is already there
  viewAt?: FilmView
  // progress goes from 0 to 1, landed is how many of the clip's hits have
  onFrame: (progress: number, landed: number) => void
  // the first whole picture is on show
  onWhole: () => void
  onEnd: () => void
}

// what a film of a clip shows at a step. with a first step of its own the film begins there and not at its run-up
export type FilmCamera = { viewAt: (step: number) => Rect | undefined; firstStep?: number }

// the camera of a clip for a picture of some shape
export type FilmView = (clip: Clip, shape: FilmShape) => FilmCamera

type Painter = {
  // the moment the film begins at. null until the picture is on the page, as its camera is made for its size
  fromMs: () => number | null
  paint: (timeMs: number, isMoving: boolean) => boolean
}

// draws one moment of the clip and says whether it is on show. a picture with art still on its way is left on the
// draft, so what is seen stays the last whole one
function createPainter({ shown, draft, viewer, replay, clip, viewAt: ownView }: Film, plan: FilmPlan): Painter {
  const { source } = replay
  let camera: FilmCamera | null = null
  let shapedFor = 0

  // the camera is made for the picture's size, which is only known once it is on the page, and again if it changes
  const shaped = (): FilmCamera | null => {
    if (!fitToBox(draft) || !fitToBox(shown)) {
      return null
    }

    if (!camera || shapedFor !== shown.clientWidth) {
      shapedFor = shown.clientWidth

      const shape = { aspectRatio: shown.clientWidth / shown.clientHeight, widthPx: shown.clientWidth }

      camera = ownView ? ownView(clip, shape) : { viewAt: filmCamera(replay, clip, plan, shape) }
    }

    return camera
  }

  const paint = (timeMs: number, isMoving: boolean) => {
    const own = shaped()

    if (!own) {
      return false
    }

    const step = stepOfTime(source, timeMs)

    const isWhole = viewer.drawStill(draft, {
      step,
      view: own.viewAt(step),
      showBubbles: clip.slots,
      isMoving,
      showOverlays: true,
    })

    if (isWhole) {
      shown.getContext('2d')?.drawImage(draft, 0, 0)
    }

    return isWhole
  }

  const fromMs = () => {
    const own = shaped()

    if (!own) {
      return null
    }

    return own.firstStep === undefined ? plan.fromMs : Math.max(plan.fromMs, timeOfStep(source, own.firstStep))
  }

  return { fromMs, paint }
}

// calls back every frame with the time since the one before, until it is stopped
function everyFrame(run: (passedMs: number) => void): () => void {
  let before = performance.now()
  let isStopped = false

  const next = (now: number) => {
    if (isStopped) {
      return
    }

    run(Math.min(now - before, longestFrameMs))
    before = now
    requestAnimationFrame(next)
  }

  requestAnimationFrame(next)

  return () => {
    isStopped = true
  }
}

function tell({ clip, onFrame }: Film, plan: FilmPlan, atMs: number): void {
  onFrame(progressOf(plan, atMs), landedAt(clip, atMs))
}

// plays the clip to its end, then says so and starts over, and returns what stops it. while another film plays it
// waits, and the clock waits for art that is still on its way
export function playFilm(film: Film): () => void {
  const { viewer, replay, onWhole, onEnd } = film
  const whole = planIn(replay, film.clip)
  const painter = createPainter(film, whole)
  const seat = playing.sit()
  let atMs: number | null = null
  let isWhole = false

  // one picture moves at a time, and the replay is one of them
  viewer.pause()

  const frame = (passedMs: number) => {
    const fromMs = seat.isOn() ? painter.fromMs() : null

    if (fromMs === null) {
      return
    }

    const plan = { ...whole, fromMs }
    const nowMs = Math.max(atMs ?? fromMs, fromMs)

    // the first picture is a still, which waits for all of its art
    if (!painter.paint(nowMs, isWhole)) {
      return
    }

    if (!isWhole) {
      isWhole = true
      onWhole()
    }

    atMs = tick(plan, nowMs, passedMs)
    tell(film, plan, atMs)

    if (isOver(plan, atMs)) {
      atMs = null
      onEnd()
    }
  }

  // the first picture is there with the film, not a frame after it
  frame(0)

  const stop = everyFrame(frame)

  return () => {
    stop()
    seat.leave()
  }
}

// shows the clip's first hit and nothing that moves, for who asked for less motion
export function showFilmStill(film: Film): () => void {
  const { clip, replay, onFrame, onWhole } = film
  const plan = planIn(replay, clip)
  const { paint } = createPainter(film, plan)
  const hitMs = clip.startMs + (clip.hits[0]?.offsetMs ?? 0) + impactMs

  const stop = everyFrame(() => {
    if (!paint(hitMs, false)) {
      return
    }

    onFrame(0, clip.hits.length)
    onWhole()
    stop()
  })

  return stop
}
