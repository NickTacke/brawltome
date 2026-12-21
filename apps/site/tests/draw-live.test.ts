import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { timelineFromReplay } from '@brawltome/replay-core'
import type { OverlayFrame } from '@brawltome/replay-viewer'
import { readMatchStory } from '../src/components/match/page/match-story'
import { drawLive } from '../src/components/match/page/replay/live-drawing'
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

describe('the hits drawn over the replay', () => {
  test('are in the order they landed, the ones on a teammate among them', () => {
    const times = replay.hits.map((hit) => hit.timeMs)

    expect(times).toEqual(times.toSorted((left, right) => left - right))
    expect(replay.hits).toHaveLength(insights.insights.stage.marks.hits.length + teamHits.length)
  })

  test('are where they landed, also past the box the insights know', () => {
    const { box } = insights.insights.stage
    const lowest = replay.hits.find((hit) => hit.timeMs === 34_000)

    expect(lowest?.at).toEqual({ x: 535.7, y: 2279 })
    expect(lowest?.at.y).toBeGreaterThan(box.minY + box.height)
  })
})

type Painted = { opacity: number; left: number; top: number; width: number; height: number }

// half a pixel to a level unit
const scale = 0.5
const stage = { width: 1920, height: 1080 }

const pathMethods = ['beginPath', 'moveTo', 'lineTo', 'closePath']

// a canvas that keeps what is laid over it, and nothing of what is drawn
function fakeContext(size: { width: number; height: number }, painted: Painted[] = []): CanvasRenderingContext2D {
  const canvas = { ...size }

  const own = {
    canvas,
    globalAlpha: 1,
    getTransform: () => ({ a: scale, b: 0, c: 0, d: scale, e: 960, f: 200 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    drawImage: ({ width, height }: { width: number; height: number }, left: number, top: number) => {
      painted.push({ opacity: context.globalAlpha, left, top, width, height })
    },
  }

  const unseen = ['save', 'restore', 'setTransform', 'fill', 'fillRect', 'fillText', 'strokeText', ...pathMethods]

  const context = { ...Object.fromEntries(unseen.map((name) => [name, () => {}])), ...own }

  return context as unknown as CanvasRenderingContext2D
}

class FakePath {
  lineTo(): void {}

  closePath(): void {}
}

beforeEach(() => {
  const createElement = () => ({ getContext: () => fakeContext({ width: 300, height: 150 }) })

  Object.assign(globalThis, { document: { createElement }, Path2D: FakePath })
})

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'document')
  Reflect.deleteProperty(globalThis, 'Path2D')
})

function trailsAt(step: number): Painted[] {
  const painted: Painted[] = []
  const view = { x: -1920, y: -400, width: 3840, height: 2160 }
  const frame = { step, view, scale, match: { timeline } } as unknown as OverlayFrame

  if (replay) {
    drawLive(fakeContext(stage, painted), frame, replay)
  }

  return painted
}

describe('the trails over the replay', () => {
  // a hard hit with no other one close by
  const isAlone = (step: number) =>
    source.launches?.every((other) => other.step === step || Math.abs(other.step - step) > 30)

  const launch = source.launches?.find((entry) => entry.strength > 20 && entry.attacker !== 0 && isAlone(entry.step))
  const hitStep = launch?.step ?? 0

  test('let a launch fade out with its arrow', () => {
    const [early] = trailsAt(hitStep + 4)
    const [late] = trailsAt(hitStep + 24)

    expect(early?.opacity).toBeCloseTo(0.9)
    expect(late?.opacity).toBeLessThan(0.4)
  })

  test('paint no more of the canvas than they cover', () => {
    const ko = story.kos.at(-1)
    const painted = [...trailsAt(hitStep + 24), ...trailsAt(stepOfTime(source, (ko?.flightFromMs ?? 0) + 300))]

    expect(painted.length).toBeGreaterThan(1)

    for (const { left, top, width, height } of painted) {
      expect(left).toBeGreaterThanOrEqual(0)
      expect(top).toBeGreaterThanOrEqual(0)
      expect(left + width).toBeLessThanOrEqual(stage.width)
      expect(top + height).toBeLessThanOrEqual(stage.height)
      expect(width * height).toBeLessThan((stage.width * stage.height) / 3)
    }
  })
})
