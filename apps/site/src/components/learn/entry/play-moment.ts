// loops a moment on a canvas while it is in view
import { brawltomeArt, drawStill, prepareMatch } from '@brawltome/match-drawing'
import { momentArtUrl } from '../game-files'
import type { Moment } from './moment'

export type MomentOptions = {
  gameUrl: string
  moment: Moment
  signal: AbortSignal
  speed: () => number
  // on every picture, without a render of the page
  onStep: (step: number) => void
  onError: (error: Error) => void
}

const visibleShare = 0.15

function fit(canvas: HTMLCanvasElement): void {
  const width = Math.round(canvas.clientWidth * devicePixelRatio)
  const height = Math.round(canvas.clientHeight * devicePixelRatio)

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
}

async function loadArt({ gameUrl, moment, signal, onError }: MomentOptions) {
  const baseUrl = momentArtUrl(gameUrl, moment.art)
  const art = brawltomeArt({ manifestUrl: `${baseUrl}manifest.json`, baseUrl, isOnDemand: true, onError })

  await art.preload?.(moment.timeline, signal)
  await art.loadAnimations(moment.wanted)

  return art
}

// goes on until the signal ends it
export async function playMoment(canvas: HTMLCanvasElement, options: MomentOptions): Promise<void> {
  const { moment, signal, speed, onStep, onError } = options
  const art = await loadArt(options)

  if (signal.aborted) {
    return
  }

  const match = prepareMatch(moment.timeline)
  const { startStep, endStep, stepMs } = moment.timeline
  let step = startStep
  let beforeMs: number | null = null
  let frame = 0

  const draw = (nowMs: number) => {
    frame = requestAnimationFrame(draw)
    step += beforeMs === null ? 0 : ((nowMs - beforeMs) * speed()) / stepMs
    beforeMs = nowMs

    if (step >= endStep) {
      step = startStep
    }

    fit(canvas)
    drawStill(canvas, { match, art, onError, cameraView: moment.view }, { step, showBubbles: false, isMoving: true })
    onStep(step)
  }

  const observer = new IntersectionObserver(
    ([entry]) => {
      cancelAnimationFrame(frame)
      beforeMs = null

      if (entry?.isIntersecting) {
        frame = requestAnimationFrame(draw)
      }
    },
    { threshold: visibleShare },
  )

  observer.observe(canvas)

  signal.addEventListener('abort', () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
  })
}
