import { describe, expect, test } from 'bun:test'
import type { Rect } from '@brawltome/replay-core'
import { cameraBoundsOf, positionAt, timelineFromReplay } from '@brawltome/replay-core'
import type { Clip } from '../src/components/match/page/clips/clip'
import { clipOfKo, clipOfOpening } from '../src/components/match/page/clips/clip'
import type { FilmShape } from '../src/components/match/page/film/camera'
import { filmCamera, narrowestFor } from '../src/components/match/page/film/camera'
import { planOf } from '../src/components/match/page/film/pace'
import { readMatchStory } from '../src/components/match/page/match-story'
import { readMatchReplay } from '../src/components/match/page/replay/match-replay'
import type { Point } from '../src/components/match/page/replay/point'
import { readTeamHits } from '../src/components/match/page/replay/team-hits'
import { stepOfTime } from '../src/components/match/viewer/use-viewer-review'
import { readTeamKoMatch } from './match-fixtures'

const { insights, timeline: source } = readTeamKoMatch()
const teamHits = readTeamHits(source)
const story = readMatchStory(insights, teamHits)
const timeline = timelineFromReplay(source)
const replay = readMatchReplay({ insights, story, teamHits, source, timeline })

if (!replay) {
  throw new Error('the fixture has a replay')
}

const card: FilmShape = { aspectRatio: 252 / 176, widthPx: 252 }
const stage: FilmShape = { aspectRatio: 16 / 9, widthPx: 468 }
const screen: FilmShape = { aspectRatio: 16 / 9, widthPx: 1064 }
const board: FilmShape = { aspectRatio: 2, widthPx: 869 }
const kos = story.kos.filter(({ killer }) => killer !== null).map((ko) => clipOfKo(story, ko))
const strings = story.openings.filter(({ hits }) => hits.length > 1).map((opening) => clipOfOpening(story, opening))
// as far as the camera goes with a player: the lines they go out at
const level = timeline.stage?.blastZones ?? cameraBoundsOf(timeline)
// from the feet to about the middle of the body, which is what has to be in the picture
const bodyMiddle = 110

const stepsOf = (clip: Clip): number[] => {
  const from = stepOfTime(source, clip.startMs + (clip.hits[0]?.offsetMs ?? 0))
  const to = clip.ko ? stepOfTime(source, clip.ko.timeMs) - 1 : stepOfTime(source, clip.endMs)

  return Array.from({ length: Math.max(to - from, 0) + 1 }, (_, index) => from + index)
}

const isInside = (view: Rect | undefined, { x, y }: Point): boolean =>
  view !== undefined && x >= view.x && x <= view.x + view.width && y >= view.y && y <= view.y + view.height

// the steps from a clip's first hit at which somebody of the clip is in play, on the level, and not in the picture: to
// its end for a stock that is taken, and to its last hit otherwise
function lostSteps(clip: Clip, shape: FilmShape): string[] {
  const viewAt = filmCamera(replay as NonNullable<typeof replay>, clip, planOf(clip), shape)
  const lastHitStep = stepOfTime(source, clip.startMs + (clip.hits.at(-1)?.offsetMs ?? 0))
  const steps = stepsOf(clip).filter((step) => clip.ko !== null || step <= lastHitStep)

  return steps.flatMap((step) => {
    const view = viewAt(step)

    return clip.slots.flatMap((slot) => {
      const feet = positionAt(timeline, slot, step)

      if (!feet || !view) {
        return []
      }

      const x = Math.min(Math.max(feet.x, level.x), level.x + level.width)
      const y = Math.min(Math.max(feet.y - bodyMiddle, level.y), level.y + level.height)

      return isInside(view, { x, y }) ? [] : [`${clip.key} slot ${slot} step ${step}`]
    })
  })
}

describe("the film's camera", () => {
  // the picture at every step of a clip's film
  const viewsOf = (clip: Clip): Rect[] => {
    const plan = planOf(clip)
    const viewAt = filmCamera(replay, clip, plan, screen)
    const [from, to] = [stepOfTime(source, plan.fromMs), stepOfTime(source, plan.toMs)]

    return Array.from({ length: to - from + 1 }, (_, index) => viewAt(from + index)).filter(
      (view) => view !== undefined,
    )
  }

  test('stands still for most clips that take no stock, no wider than twice its closest', () => {
    const calm = strings.filter(({ ko }) => ko === null).map(viewsOf)
    const still = calm.filter((views) => views.every((view) => view.x === views[0]?.x && view.width === views[0].width))

    expect(still.length).toBeGreaterThan(calm.length / 2)

    for (const [view] of still) {
      expect(view?.width).toBeLessThanOrEqual(narrowestFor(screen.widthPx) * 2)
    }
  })

  test('never moves or widens faster than the eye follows, hits and KOs included', () => {
    const middle = (view: Rect) => ({ x: view.x + view.width / 2, y: view.y + view.height / 2 })

    const fastest = [...kos, ...strings].map((clip) => {
      const shares = viewsOf(clip).flatMap((view, index, views) => {
        const next = views[index + 1]

        if (!next) {
          return []
        }

        const [from, to] = [middle(view), middle(next)]

        return [Math.abs(to.x - from.x), Math.abs(to.y - from.y), Math.abs(next.width - view.width)].map(
          (moved) => moved / view.width,
        )
      })

      return Math.max(...shares)
    })

    // of the picture's width, at a step of 16 ms
    expect(Math.max(...fastest)).toBeLessThan(0.03)
  })

  test('has everybody of the clip in the picture from the first hit on, at every size', () => {
    const lost = [card, stage, screen, board].flatMap((shape) =>
      [...kos, ...strings].flatMap((clip) => lostSteps(clip, shape)),
    )

    expect(kos.length).toBeGreaterThan(0)
    expect(strings.length).toBeGreaterThan(0)
    expect(lost).toEqual([])
  })

  test('is closer in a small picture than in a large one', () => {
    expect([narrowestFor(252), narrowestFor(560), narrowestFor(869)]).toEqual([760, 930, 1100])
  })

  test('has somebody of the clip in the picture all the way up to the first hit', () => {
    const empty = [...kos, ...strings].flatMap((clip) => {
      const plan = planOf(clip)
      const fromStep = stepOfTime(source, plan.fromMs)
      const hitStep = stepOfTime(source, clip.startMs + (clip.hits[0]?.offsetMs ?? 0))
      const viewAt = filmCamera(replay, clip, plan, stage)

      const isInAt = (slot: number, step: number) => {
        const feet = positionAt(timeline, slot, step)

        return feet ? isInside(viewAt(step), { x: feet.x, y: feet.y - bodyMiddle }) : false
      }

      return Array.from({ length: hitStep - fromStep }, (_, index) => fromStep + index)
        .filter((step) => !clip.slots.some((slot) => isInAt(slot, step)))
        .map((step) => `${clip.key} step ${step}`)
    })

    expect(empty).toEqual([])
  })

  test('keeps the move named under the feet in the picture', () => {
    const clip = strings[0]
    const viewAt = filmCamera(replay, clip, planOf(clip), card)
    const hitStep = stepOfTime(source, clip.startMs + (clip.hits[0]?.offsetMs ?? 0))
    const view = viewAt(hitStep)
    const feet = positionAt(timeline, clip.attacker ?? 0, hitStep)

    if (!view || !feet) {
      throw new Error('the attacker is in play at the first hit')
    }

    // the name stands this far under the feet in a picture of the card's size
    const labelBelow = (46 * view.width) / card.widthPx
    const lowest = Math.min(feet.y + labelBelow, level.y + level.height)

    expect(view.y + view.height).toBeGreaterThanOrEqual(lowest)
  })
})
