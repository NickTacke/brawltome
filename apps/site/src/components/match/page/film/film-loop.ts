import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { stepOfTime } from '../../viewer/use-viewer-review'
import type { Clip } from '../clips/clip'
import type { MatchReplay } from '../replay/match-replay'
import { fitToBox } from '../replay/stills'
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
  // progress goes from 0 to 1, landed is how many of the clip's hits have
  onFrame: (progress: number, landed: number) => void
  // the first whole picture is on show
  onWhole: () => void
  onEnd: () => void
}

type Painter = (timeMs: number, isMoving: boolean) => boolean

// draws one moment of the clip and says whether it is on show. a picture with art still on its way is left on the
// draft, so what is seen stays the last whole one
function createPainter({ shown, draft, viewer, replay, clip }: Film, plan: FilmPlan): Painter {
  const { source } = replay
  let viewAt: ReturnType<typeof filmCamera> | null = null
  let shapedFor = 0

  return (timeMs, isMoving) => {
    if (!fitToBox(draft) || !fitToBox(shown)) {
      return false
    }

    // the camera is made for the picture's size, which is only known once it is on the page, and again if it changes
    if (!viewAt || shapedFor !== shown.clientWidth) {
      shapedFor = shown.clientWidth

      viewAt = filmCamera(replay, clip, plan, {
        aspectRatio: shown.clientWidth / shown.clientHeight,
        widthPx: shown.clientWidth,
      })
    }

    const step = stepOfTime(source, timeMs)

    const isWhole = viewer.drawStill(draft, {
      step,
      view: viewAt(step),
      showBubbles: clip.slots,
      isMoving,
      showOverlays: true,
    })

    if (isWhole) {
      shown.getContext('2d')?.drawImage(draft, 0, 0)
    }

    return isWhole
  }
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
  const plan = planIn(replay, film.clip)
  const paint = createPainter(film, plan)
  const seat = playing.sit()
  let atMs = plan.fromMs
  let isWhole = false

  // one picture moves at a time, and the replay is one of them
  viewer.pause()

  const frame = (passedMs: number) => {
    // the first picture is a still, which waits for all of its art
    if (!seat.isOn() || !paint(atMs, isWhole)) {
      return
    }

    if (!isWhole) {
      isWhole = true
      onWhole()
    }

    atMs = tick(plan, atMs, passedMs)
    tell(film, plan, atMs)

    if (isOver(plan, atMs)) {
      atMs = plan.fromMs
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
  const paint = createPainter(film, plan)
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
