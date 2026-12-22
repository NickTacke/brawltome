import { describe, expect, test } from 'bun:test'
import { positionAt, timelineFromReplay } from '@brawltome/replay-core'
import type { Clip } from '../src/components/match/page/clips/clip'
import { clipOfKo, loopOf } from '../src/components/match/page/clips/clip'
import { clipCamera } from '../src/components/match/page/clips/clip-camera'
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
const ko = story.kos.find(({ killer, victim }) => killer === 4 && victim === 3)

if (!replay || !ko) {
  throw new Error('the fixture has a replay and a KO by a teammate')
}

const clip = clipOfKo(story, ko)
const { fromMs, toMs } = loopOf(clip)
const range = { fromStep: stepOfTime(source, fromMs), toStep: stepOfTime(source, toMs) }

const cameraOf = (of: Clip) => clipCamera(replay, of, range, 16 / 9)

describe("the mini player's camera", () => {
  const viewAt = cameraOf(clip)

  function isInView(slot: number, step: number): boolean {
    const [view, at] = [viewAt(step), positionAt(timeline, slot, step)]

    if (!view || !at) {
      return false
    }

    return at.x > view.x && at.x < view.x + view.width && at.y > view.y && at.y < view.y + view.height
  }

  test('has both players in its picture when the hit lands', () => {
    const hitStep = stepOfTime(source, clip.startMs)

    expect(isInView(4, hitStep)).toBe(true)
    expect(isInView(3, hitStep)).toBe(true)
  })

  test('waits where the hit lands', () => {
    const [waiting, hit] = [viewAt(range.fromStep), viewAt(stepOfTime(source, clip.startMs) - 60)]

    expect(waiting).toEqual(hit)
  })

  test('keeps the shape of the picture at every step', () => {
    for (let step = range.fromStep; step <= range.toStep; step += 1) {
      const view = viewAt(step)

      expect((view?.width ?? 0) / (view?.height ?? 1)).toBeCloseTo(16 / 9)
    }
  })

  test('glides, and stays where they went out instead of jumping to where they come back', () => {
    for (let step = range.fromStep + 1; step <= range.toStep; step += 1) {
      const [before, after] = [viewAt(step - 1), viewAt(step)]

      expect(Math.hypot((after?.x ?? 0) - (before?.x ?? 0), (after?.y ?? 0) - (before?.y ?? 0))).toBeLessThan(120)
    }
  })

  test('shows the whole stage when nobody of the clip is there', () => {
    expect(cameraOf({ ...clip, ko: null, slots: [9] })(range.fromStep)).toBeUndefined()
  })
})
