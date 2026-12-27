import type { Rect } from '@brawltome/replay-core'
import { positionAt } from '@brawltome/replay-core'
import { stepOfTime } from '../../viewer/use-viewer-review'
import type { Clip } from '../clips/clip'
import { filmCamera } from '../film/camera'
import type { FilmCamera, FilmView } from '../film/film-loop'
import { planIn } from '../film/pace'
import type { MatchReplay } from '../replay/match-replay'
import type { Point } from '../replay/point'
import type { Dodge } from './dodges'

// a dodge's white ball hides the legend at first. this far in it has thinned to a crescent and they show through
// it, on the spot as to a side
const poseSteps = 11
// the camera is the one of the players' films. a film is small and stands still while its players stay near, but
// this picture is large and a dodge is quick, so it follows them as soon as they leave what is closest
const stillUpTo = 1.15
// what of a player has to be in a picture: from the feet, their position, up to over the head, with some air
const headAbove = 200
const air = 50

// what a picture of a dodge shows: the moment, the part of the stage, and the two it is about
export type DodgeShot = {
  step: number
  // who made it and the enemy it was about. everybody else is only faintly there
  slots: number[]
  viewFor: (aspectRatio: number, widthPx: number) => Rect | null
}

// the step a picture of a dodge is taken at
export function poseStepOf(dodge: Dodge): number {
  return dodge.step + poseSteps
}

function isHeld({ x, y, width, height }: Rect, feet: Point): boolean {
  const isAcross = feet.x - air >= x && feet.x + air <= x + width

  return isAcross && feet.y - headAbove >= y && feet.y + air <= y + height
}

// how far a stretch has to move to hold another, which is shorter than it
function shiftFor(from: number, length: number, low: number, high: number): number {
  return Math.min(0, low - from) + Math.max(0, high - from - length)
}

// the view moved as little as it takes to have a player in it
function holding(view: Rect, feet: Point | undefined): Rect {
  if (!feet) {
    return view
  }

  return {
    ...view,
    x: view.x + shiftFor(view.x, view.width, feet.x - air, feet.x + air),
    y: view.y + shiftFor(view.y, view.height, feet.y - headAbove, feet.y + air),
  }
}

// where a player of a clip is at a step. once they are out they stay where they went out, as the game puts them
// back at the start, which no picture must follow
function placeIn({ source, timeline }: MatchReplay, clip: Clip, slot: number): (step: number) => Point | undefined {
  const fromStep = stepOfTime(source, clip.startMs)
  const status = source.state.find((own) => own.slot === slot)?.status ?? []
  const out = status.find(([step, name]) => step > fromStep && name === 'ko')
  const lastStep = out ? out[0] - 1 : Infinity

  return (step) => positionAt(timeline, slot, Math.min(step, lastStep))
}

// the step a dodge's film begins at: the first of its run-up from which the picture holds where the two are in the
// still, so the still is the film's first view also where the camera has to travel to the dodge
function firstStepOf(replay: MatchReplay, clip: Clip, viewAt: FilmCamera['viewAt']): number {
  const { source, timeline } = replay
  const poseStep = stepOfTime(source, clip.haltMs ?? clip.startMs) + poseSteps
  const posed = viewAt(poseStep)
  const feet = clip.slots.flatMap((slot) => positionAt(timeline, slot, poseStep) ?? [])
  const held = feet.filter((own) => posed && isHeld(posed, own))

  for (let step = stepOfTime(source, planIn(replay, clip).fromMs); step < poseStep; step += 1) {
    const view = viewAt(step)

    if (view && held.every((own) => isHeld(view, own))) {
      return step
    }
  }

  return poseStep
}

// the camera that follows the two of a dodge through its film. the film's camera stops at the edge of what the game
// shows, and a dodge off the stage is made past it, so here the picture goes on with them: with the enemy as far as
// that leaves the one who dodged in it
export function dodgeViewOf(replay: MatchReplay): FilmView {
  return (clip, shape) => {
    const filmed = filmCamera(replay, clip, planIn(replay, clip), { ...shape, stillUpTo })
    const places = clip.slots.toReversed().map((slot) => placeIn(replay, clip, slot))

    const viewAt = (step: number) => {
      const view = filmed(step)

      return view ? places.reduce((held, placeAt) => holding(held, placeAt(step)), view) : undefined
    }

    return { viewAt, firstStep: firstStepOf(replay, clip, viewAt) }
  }
}

// a dodge as its film shows it: the moment the players show through the ball, in the view the film begins with
export function shotOf(dodge: Dodge, clip: Clip, view: FilmView): DodgeShot {
  const step = poseStepOf(dodge)

  const viewFor = (aspectRatio: number, widthPx: number) => {
    const camera = view(clip, { aspectRatio, widthPx })

    return camera.viewAt(camera.firstStep ?? step) ?? null
  }

  return { step, slots: clip.slots, viewFor }
}
