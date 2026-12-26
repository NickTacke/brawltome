import { describe, expect, test } from 'bun:test'
import type { Clip } from '../src/components/match/page/clips/clip'
import type { StoryKo, StoryMoment } from '../src/components/match/page/match-story'
import { readMatchStory } from '../src/components/match/page/match-story'
import { momentLabel } from '../src/components/match/page/moments/MomentRow'
import { neighbourOf, momentOf as ownMoment, progressAt } from '../src/components/match/page/moments/moment-progress'
import { clipOfMoment } from '../src/components/match/page/player/moment-clip'
import { readTeamHits } from '../src/components/match/page/replay/team-hits'
import { byPlayer, matchOptionsOf } from '../src/components/match/page/search/match-options'
import { isShown } from '../src/components/match/page/search/search-option'
import { readInsights, readTeamKoMatch } from './match-fixtures'

const story = readMatchStory(readInsights('duel-a'))
const { moments } = story

const nowhere = { target: null, stop: null, placed: null }

function momentOf(index: number, startMs: number, offsets: number[]): StoryMoment {
  return {
    index,
    key: `punish-${index}`,
    startMs,
    endMs: startMs + (offsets.at(-1) ?? 0),
    attacker: 1,
    victim: 2,
    damage: 10,
    hits: offsets.map((offsetMs) => ({ code: 'nAir', weapon: 'Sword', damage: 5, offsetMs, isTrue: false })),
    ko: null,
    lead: null,
  }
}

describe('the moments of a match', () => {
  test('hold every opening and every KO, in the order they happened', () => {
    const starts = moments.map((moment) => moment.startMs)

    expect(starts).toEqual(starts.toSorted((left, right) => left - right))
    expect(moments.filter((moment) => moment.ko)).toHaveLength(story.kos.length)
    expect(moments.filter((moment) => moment.hits.length > 0)).toHaveLength(story.openings.length)
  })

  test('say a hit once, also when the KO came a while after it', () => {
    const all = (['duel-a', 'duel-b', 'doubles-a', 'doubles-b'] as const).map(readInsights)
    const knockouts = all.flatMap(({ insights }) => insights.knockouts)

    expect(knockouts.some(({ punishIndex, move }) => punishIndex === null && move !== null)).toBe(true)

    for (const insights of all) {
      const own = readMatchStory(insights)

      const alone = own.moments.filter(({ hits, ko }) => hits.length === 0 && ko?.killer !== null && !ko?.isByTeammate)

      expect(alone).toEqual([])
      expect(own.moments.filter(({ ko }) => ko !== null)).toHaveLength(own.kos.length)
    }
  })

  test('say it once however long the way to the blast line took', () => {
    const insights = structuredClone(readInsights('doubles-b'))

    const late = insights.insights.knockouts.find(
      ({ punishIndex, move, isByTeammate }) => punishIndex === null && move !== null && !isByTeammate,
    )

    const hit = insights.insights.stage.marks.hits.findLast(
      ({ target, timeMs }) => target === late?.victim && timeMs <= late.timeMs,
    )

    if (!late || !hit) {
      throw new Error('doubles-b has no late KO')
    }

    const key = insights.insights.moments.find(({ knockout }) => knockout?.timeMs === late.timeMs)
    const farMs = hit.timeMs + 6100

    late.timeMs = farMs

    if (key?.knockout) {
      key.knockout.timeMs = farMs
    }

    const own = readMatchStory(insights)
    const ko = own.kos.find(({ timeMs }) => timeMs === farMs)

    expect(ko?.opening).not.toBeNull()
    expect(own.moments.filter((moment) => moment.ko === ko)).toHaveLength(1)
  })

  test('hold the KOs no opening led to in a 2v2', () => {
    const team = readMatchStory(readInsights('doubles-b'))
    const alone = team.moments.filter((moment) => moment.ko && moment.hits.length === 0)

    expect(team.moments.filter((moment) => moment.ko)).toHaveLength(team.kos.length)
    expect(alone.length).toBeGreaterThan(0)
    expect(alone.every((moment) => moment.ko?.opening === null)).toBe(true)
  })

  test('are followed by the clock: the last one begun, and the hits of it that have landed', () => {
    const own = [momentOf(0, 1000, [0, 400]), momentOf(1, 5000, [0])]

    expect(progressAt(own, 500)).toEqual({ index: -1, landed: 0 })
    expect(progressAt(own, 1100)).toEqual({ index: 0, landed: 1 })
    expect(progressAt(own, 3000)).toEqual({ index: 0, landed: 2 })
    expect(progressAt(own, 5000)).toEqual({ index: 1, landed: 1 })
  })

  test('stay on the one the replay halts after, though another has begun', () => {
    const own = [momentOf(0, 1000, [0, 400]), momentOf(1, 1300, [0])]

    expect(progressAt(own, 1900)).toEqual({ index: 1, landed: 1 })
    expect(progressAt(own, 1900, { ...nowhere, stop: 0 })).toEqual({ index: 0, landed: 2 })
    expect(progressAt(own, 500, { ...nowhere, stop: 1 })).toEqual({ index: -1, landed: 0 })
  })

  test('halt on a hit at once, also right after another', () => {
    const own = [momentOf(0, 1000, [0]), momentOf(1, 1033, [0])]

    expect(progressAt(own, 1033, { ...nowhere, stop: 1 }).index).toBe(1)
  })

  test('go down the list one by one, and stay on the later of two fights at once', () => {
    const own = [momentOf(0, 1000, [0, 1500]), momentOf(1, 1300, [0])]

    expect([1000, 1299, 1300, 2400, 2600].map((timeMs) => progressAt(own, timeMs).index)).toEqual([0, 0, 1, 1, 1])
  })

  test('stay on the one the replay was put on while it is played', () => {
    const own = [momentOf(0, 1000, [0, 1500]), momentOf(1, 1300, [0])]
    const currentAt = (timeMs: number, placed: number | null) => progressAt(own, timeMs, { ...nowhere, placed }).index

    expect(currentAt(1400, null)).toBe(1)
    expect(currentAt(1400, 0)).toBe(0)
    expect(currentAt(2600, 0)).toBe(1)
  })

  test('never go back up from the one the replay was put on, and the next has its whole turn', () => {
    const own = [0, 1, 2]
      .map((index) => momentOf(index, 1000, [0]))
      .concat(momentOf(3, 1190, [0]), momentOf(4, 1300, [0]))

    const indexAt = (timeMs: number) => progressAt(own, timeMs, { ...nowhere, placed: 2 }).index

    expect([1000, 1249, 1250, 1499, 1500].map(indexAt)).toEqual([2, 2, 3, 3, 4])
    // before it, as when the match begins again, they are followed as ever
    expect(indexAt(500)).toBe(-1)
  })

  test('are on the one asked for from its run-up on', () => {
    const own = [momentOf(0, 1000, [0, 1500]), momentOf(1, 1300, [0]), momentOf(2, 9000, [0])]

    expect(progressAt(own, 1200, { ...nowhere, target: 2 })).toEqual({ index: 2, landed: 0 })
  })

  test('each have their turn when the next begins a frame later or on the same hit', () => {
    const own = [momentOf(0, 1000, [0]), momentOf(1, 1000, [0]), momentOf(2, 1033, [0])]

    expect([1000, 1249, 1250, 1499, 1500].map((timeMs) => progressAt(own, timeMs).index)).toEqual([0, 0, 1, 1, 2])
  })

  test('of a real 2v2 only ever go down the list, and none of them blinks', () => {
    const { moments: own } = readMatchStory(readInsights('doubles-a'))
    const frames = Array.from({ length: Math.ceil((own.at(-1)?.startMs ?? 0) / 16) }, (_, frame) => frame * 16)
    const indexes = frames.map((timeMs) => progressAt(own, timeMs).index)
    const starts = indexes.flatMap((index, frame) => (index === indexes[frame - 1] ? [] : [frame]))
    const lengths = starts.slice(1).map((start, turn) => (start - (starts[turn] ?? 0)) * 16)

    expect(indexes).toEqual(indexes.toSorted((left, right) => left - right))
    expect(Math.min(...lengths)).toBeGreaterThan(200)
  })

  test('are kept by player and by KO', () => {
    const [player] = story.players
    const picks = [byPlayer(player), ...matchOptionsOf(story).result.filter(({ key }) => key === 'ko')]
    const kept = moments.filter((moment) => isShown(moment, picks))

    expect(kept.length).toBeGreaterThan(0)
    expect(kept.every((moment) => moment.attacker === player.slot && moment.ko !== null)).toBe(true)
  })

  test('are found for a clip by who hit whom, and when', () => {
    const [onSecond, onThird] = [momentOf(0, 1000, [0]), { ...momentOf(1, 1000, [0]), victim: 3 }]
    const clip = { attacker: 1, startMs: 1016, slots: [1, 3], hits: [] as Clip['hits'] } as Clip

    expect(ownMoment([onSecond, onThird], clip)).toBe(onThird)
    expect(ownMoment([onSecond, onThird], { ...clip, startMs: 1200 })).toBeNull()
  })

  test('of a string on two enemies are the one the clip halts on, not the later one with the KO', () => {
    const ko = {} as StoryKo
    const [onSecond, onThird] = [momentOf(0, 1000, [0]), { ...momentOf(1, 1300, [0]), victim: 3, ko }]
    const clip = { attacker: 1, startMs: 1000, slots: [1, 2, 3], hits: onSecond.hits, ko, haltMs: 1000 } as Clip

    expect(ownMoment([onSecond, onThird], clip)).toBe(onSecond)
    expect(ownMoment([onSecond, onThird], { ...clip, haltMs: 1300 })).toBe(onThird)
  })

  test('are found for the clip of every card, which begins before the first hit', () => {
    for (const name of ['duel-a', 'duel-b', 'doubles-a', 'doubles-b'] as const) {
      const own = readMatchStory(readInsights(name))

      const missed = own.moments.filter((moment) => {
        const clip = clipOfMoment(own, moment)

        return clip === null || ownMoment(own.moments, clip) !== moment
      })

      expect(missed).toEqual([])
    }
  })

  test('without an opening begin and halt on the hit that took the stock, and a fall halts just before its KO', () => {
    const team = readMatchStory(readInsights('doubles-b'))

    for (const moment of team.moments.filter(({ hits }) => hits.length === 0)) {
      const { ko } = moment

      expect(moment.startMs).toBe(ko?.killer === null ? ko.timeMs - 80 : (ko?.flightFromMs ?? 0))
    }
  })

  test('step to the next one of the list, also from one that is not in it', () => {
    const shown = [momentOf(2, 2000, [0]), momentOf(6, 6000, [0])]

    expect(neighbourOf(shown, 4, 1)?.index).toBe(6)
    expect(neighbourOf(shown, 4, -1)?.index).toBe(2)
    expect(neighbourOf(shown, 6, 1)).toBeNull()
  })
})

describe('a KO by a teammate', () => {
  const { insights, timeline } = readTeamKoMatch()
  const teamKo = (from: typeof story) => from.kos.find((ko) => ko.killer === 4 && ko.victim === 3)

  test('is named by the move that hit the teammate, which only the replay has', () => {
    expect(teamKo(readMatchStory(insights, readTeamHits(timeline)))).toMatchObject({ code: 'nLight', weapon: 'Axe' })
  })

  test('has no move until the replay is there, and is not taken for a fall', () => {
    expect(teamKo(readMatchStory(insights))?.code).toBeNull()
  })

  test('leaves SD to the KOs nobody is credited with', () => {
    const { kos } = readMatchStory(insights, readTeamHits(timeline))

    expect(kos.some((ko) => ko.killer === null)).toBe(true)
    expect(kos.every((ko) => (ko.code === 'SD') === (ko.killer === null))).toBe(true)
  })
})

describe('what a screen reader says for a moment', () => {
  const { insights, timeline } = readTeamKoMatch()
  const team = readMatchStory(insights, readTeamHits(timeline))
  const labels = team.moments.map((moment) => momentLabel(moment, team.players))

  test('names a fall, a KO without an opening and an opening', () => {
    expect(labels.some((label) => /^1:02, Player A falls out at \d+$/.test(label))).toBe(true)
    expect(labels.some((label) => /^0:38, Player D knocks out Player C: nLight, at \d+$/.test(label))).toBe(true)
    expect(labels.some((label) => /^\d:\d\d, Player \w hits Player \w: \w.*, \d+, KO$/.test(label))).toBe(true)
    expect(labels.join()).not.toMatch(/sd|Nobody/)
  })
})
