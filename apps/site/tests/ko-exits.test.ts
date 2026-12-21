import { describe, expect, test } from 'bun:test'
import { timelineFromReplay } from '@brawltome/replay-core'
import { readMatchStory } from '../src/components/match/page/match-story'
import { readKoExits } from '../src/components/match/page/replay/ko-exits'
import { readTeamHits } from '../src/components/match/page/replay/team-hits'
import { timeOfStep } from '../src/components/match/viewer/use-viewer-review'
import { readTeamKoMatch } from './match-fixtures'

const { insights, timeline: source } = readTeamKoMatch()
const timeline = timelineFromReplay(source)
const blast = { x: -10_000, y: -10_000, width: 20_000, height: 20_000 }

const teamKoOf = (story: ReturnType<typeof readMatchStory>) => {
  const ko = story.kos.find(({ killer, victim }) => killer === 4 && victim === 3)

  if (!ko) {
    throw new Error('the match has no KO by a teammate')
  }

  return ko
}

describe("a teammate's KO", () => {
  test("flies out from the teammate's hit, not from an enemy's before it", () => {
    const enemyHit = insights.insights.stage.marks.hits.findLast(
      ({ target, timeMs }) => target === 3 && timeMs < 39_712,
    )

    expect(enemyHit?.timeMs).toBe(34_736)
    expect(teamKoOf(readMatchStory(insights, readTeamHits(source))).flightFromMs).toBe(38_464)
  })

  test('shows the last of the fall until the replay is there', () => {
    expect(teamKoOf(readMatchStory(insights)).flightFromMs).toBe(39_712 - 1500)
  })
})

describe('the way out of a KO', () => {
  test('starts in the life it ended, not in the one before', () => {
    const { kos } = readMatchStory(insights, readTeamHits(source))
    const [first, second] = kos.filter((ko) => ko.victim === 3)

    if (!first || !second) {
      throw new Error('player 3 is knocked out twice in this match')
    }

    const [exit] = readKoExits([{ ...second, flightFromMs: first.timeMs - 500 }], timeline, source, blast)
    const start = timeOfStep(source, exit?.samples[0]?.step ?? 0)

    expect(start).toBeGreaterThan(first.timeMs)
    expect(exit?.samples.length).toBeGreaterThan(1)
  })
})
