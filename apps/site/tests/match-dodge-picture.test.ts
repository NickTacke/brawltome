import { describe, expect, test } from 'bun:test'
import { positionAt, timelineFromReplay } from '@brawltome/replay-core'
import { readDodgeClips } from '../src/components/match/page/below/dodge-clips'
import { dodgeViewOf, poseStepOf, shotOf } from '../src/components/match/page/below/dodge-picture'
import { readDodges } from '../src/components/match/page/below/dodges'
import type { FilmShape } from '../src/components/match/page/film/camera'
import { planIn } from '../src/components/match/page/film/pace'
import { readMatchStory } from '../src/components/match/page/match-story'
import { readMatchReplay } from '../src/components/match/page/replay/match-replay'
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

const enemiesOf = (slot: number) =>
  story.sides
    .filter(({ players }) => !players.some((own) => own.slot === slot))
    .flatMap(({ players }) => players.map((own) => own.slot))

const dodges = story.players.flatMap(({ slot }) => readDodges({ ...replay, enemiesOf }, slot))
const clips = readDodgeClips(story, dodges)
const view = dodgeViewOf(replay)

// the picture on a wide screen, on a laptop and on a phone
const shapes: FilmShape[] = [
  { aspectRatio: 870 / 410, widthPx: 870 },
  { aspectRatio: 600 / 360, widthPx: 600 },
  { aspectRatio: 16 / 10, widthPx: 350 },
]

const cases = shapes.flatMap((shape) => dodges.map((dodge) => ({ shape, dodge, clip: clips.clipOf(dodge) })))

describe('the string that punished a dodge', () => {
  test('counts only the damage it did after the dodge', () => {
    const punished = dodges.filter(({ end }) => end === 'hit').map((dodge) => clips.clipOf(dodge))

    expect(punished.length).toBeGreaterThan(10)

    for (const { hits, damage } of punished) {
      expect(damage).toBeCloseTo(hits.reduce((sum, hit) => sum + hit.damage, 0))
    }
  })
})

describe('the picture of a dodge', () => {
  test('is there for every dodge of the match', () => {
    expect(dodges.length).toBeGreaterThan(20)
  })

  test('is the first view of its film', () => {
    for (const { shape, dodge, clip } of cases) {
      const camera = view(clip, shape)
      const still = shotOf(dodge, clip, view).viewFor(shape.aspectRatio, shape.widthPx)

      expect(camera.firstStep).toBeDefined()
      expect(still).toEqual(camera.viewAt(camera.firstStep ?? 0) ?? null)
    }
  })

  test('has the one who dodged in it, at the moment it shows', () => {
    const lost = cases.filter(({ shape, dodge, clip }) => {
      const still = shotOf(dodge, clip, view).viewFor(shape.aspectRatio, shape.widthPx)
      const feet = positionAt(timeline, dodge.slot, poseStepOf(dodge))

      if (!still || !feet) {
        return true
      }

      return feet.x < still.x || feet.x > still.x + still.width || feet.y < still.y || feet.y > still.y + still.height
    })

    expect(lost.map(({ dodge }) => dodge.key)).toEqual([])
  })

  test('begins its film no earlier than the run-up and no later than the moment it shows', () => {
    for (const { shape, dodge, clip } of cases) {
      const first = view(clip, shape).firstStep ?? 0

      expect(first).toBeGreaterThanOrEqual(stepOfTime(source, planIn(replay, clip).fromMs))
      expect(first).toBeLessThanOrEqual(poseStepOf(dodge))
    }
  })

  test('keeps the run-up for most dodges', () => {
    const late = cases.filter(({ shape, dodge, clip }) => (view(clip, shape).firstStep ?? 0) > dodge.step)

    expect(late.length).toBeLessThan(cases.length / 4)
  })
})
