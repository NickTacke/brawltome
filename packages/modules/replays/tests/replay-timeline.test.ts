import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { replayTimelineSchema } from '@brawltome/contracts'
import { REPLAY_TIMELINE_TRIM } from '../domain/keys'
import type { Dropped } from '../replay-timeline'
import { trimReplayTimeline } from '../replay-timeline'
import { lineCasts, lineExhaustedCast } from './fixtures/casts'
import { lineHurtboxes, lineLaunches } from './fixtures/hurtboxes-launches'
import type { InsightFixtureName } from './fixtures/insight-lines'
import { insightFixtureNames, insightLine } from './fixtures/insight-lines'
import { makeLine } from './fixtures/lines'
import { lineHitboxes, lineMotion } from './fixtures/motion-hitboxes'
import { lineStage } from './fixtures/stage'

type RawLine = {
  timeline: {
    inputBits?: Record<string, number>
    events: Array<Record<string, unknown>>
    state: Record<string, Record<string, unknown>>
    positions: Record<string, unknown>
    objects: Array<Record<string, unknown>>
    playerLooks?: unknown
    stage?: unknown
    motion?: unknown
    hitboxes?: unknown
    hurtboxes?: unknown
    launches?: unknown
    casts?: unknown
    shakes?: unknown
    sidekicks?: unknown
    sounds?: unknown
  }
}

// the whole line's timeline goes out, so the bounds sit just above the largest fixture of each kind
const maxBytes: Record<'duel' | 'doubles', { raw: number; gzipped: number }> = {
  duel: { raw: 1024 * 1024, gzipped: 200 * 1024 },
  doubles: { raw: 1.6 * 1024 * 1024, gzipped: 350 * 1024 },
}

// what the trim made of fullLine() at that trim number
const keptTrim = { trim: 10, sha256: '3fdf7be8835f5d06c954dc5095b5604ed77f2ffe22c589c7e37631aa638f1b1c' }

// a real match with every part the fixture's older parser didn't write yet
function fullLine(): RawLine {
  const line = readFixtureLine()
  const [object, ...objects] = line.timeline.objects
  const look = { customArt: [['Gfx.swf', 'Pet', 2]], colorSwaps: [[1, 2, 0]] }
  const drawn = { follows: 2, look: 0, behind: true, order: [[380, 4]], alpha: [[390, 0.5]], tint: [0, 5518660, 0.24] }

  line.timeline.state['1'] = { ...line.timeline.state['1'], look: [[0, 0]], order: [[0, 3]] }

  return {
    ...line,
    timeline: {
      ...line.timeline,
      objects: [{ ...object, ...drawn }, ...objects],
      playerLooks: [look],
      stage: lineStage(),
      motion: lineMotion(),
      hitboxes: lineHitboxes(),
      hurtboxes: lineHurtboxes(),
      launches: lineLaunches(),
      casts: lineCasts(),
      shakes: [[40, 6]],
      sidekicks: [
        {
          slot: 1,
          file: 'Animation_Robot.swf',
          class: 'a__AnimationRobot',
          area: [-1000, -450, 2000, 1050],
          states: [[0, 'waiting']],
          animation: [[0, 0, 0, 0.5]],
          transform: [],
          look: 0,
          tint: [0, 7563118, 0.44],
        },
      ],
      sounds: { names: ['MVT_Jump_Play'], played: [[40, 0, null, 52]] },
    },
  }
}

function readFixtureLine(name: InsightFixtureName = 'duel-a'): RawLine {
  return JSON.parse(insightLine(name)) as RawLine
}

function trimmed(line: unknown) {
  const timeline = trimReplayTimeline(line, 'dev-1')

  if (!timeline) {
    throw new Error('the fixture line has a timeline')
  }

  return timeline
}

describe('replay timeline', () => {
  test.each([...insightFixtureNames])('%s matches the version 1 schema exactly', (name: InsightFixtureName) => {
    const timeline = trimmed(readFixtureLine(name))

    // the schema strips any key it doesn't name, so equality means the timeline has none
    expect(replayTimelineSchema.parse(timeline)).toEqual(timeline)
    expect(timeline).toMatchObject({ version: 1, build: 'dev-1', patch: '11.00', stepMs: 16 })
  })

  test('gives a new trim number to an output that changed', () => {
    const json = JSON.stringify(trimmed(fullLine()))
    const sha256 = createHash('sha256').update(json).digest('hex')

    expect(
      { trim: REPLAY_TIMELINE_TRIM, sha256 },
      'the trimmed timeline changed: raise REPLAY_TIMELINE_TRIM in keys.ts, or matches read before keep their old copy. then update keptTrim',
    ).toEqual(keptTrim)
  })

  test.each([...insightFixtureNames])('%s stays within its size', (name: InsightFixtureName) => {
    const json = JSON.stringify(trimmed(readFixtureLine(name)))
    const bounds = maxBytes[name.startsWith('duel') ? 'duel' : 'doubles']

    expect(json.length).toBeLessThan(bounds.raw)
    expect(gzipSync(json).length).toBeLessThan(bounds.gzipped)
  })

  test("keeps every event, object, animation and look of the line, and each player's series", () => {
    const line = readFixtureLine('doubles-a')
    const timeline = trimmed(line)

    expect(timeline.events.length).toBe(line.timeline.events.length)
    expect(timeline.objects.length).toBe(line.timeline.objects.length)
    expect(timeline.state.map((state) => state.slot)).toEqual([1, 2, 3, 4])
    expect(timeline.positions.slots.map((track) => track.slot)).toEqual([1, 2, 3, 4])
    expect(timeline.state[0]?.animation).toEqual(line.timeline.state['1']?.animation as never)
    expect(timeline.state[0]?.gravityCancel).toEqual(line.timeline.state['1']?.gravityCancel as never)
    expect(timeline.animations[0]).toEqual({ class: expect.any(String), name: expect.any(String) })
  })

  test('names the buttons held by the bits the line names, and a bit it does not name by its value', () => {
    const line = readFixtureLine()

    line.timeline.inputBits = { up: 1, jump: 16, heavyAttack: 64 }

    line.timeline.state['1'] = {
      ...line.timeline.state['1'],
      input: [
        [400, 0],
        [401, 17],
        [402, 64 + 4096],
        [403, -2147483648],
      ],
    }

    expect(trimmed(line).state[0]?.input).toEqual([
      [400, []],
      [401, ['up', 'jump']],
      [402, ['heavyAttack', 'bit4096']],
      [403, ['bit2147483648']],
    ])
  })

  test('gives an object the fields a line leaves out when they are empty', () => {
    const line = readFixtureLine()

    line.timeline.objects = [
      {
        from: 380,
        to: 398,
        owner: 1,
        file: 'SFX_1.swf',
        class: 'a_DashForward',
        animation: [[380, 3, 0.384, 0.384]],
        transform: [[380, 0.8, 0, 0, 0.8, -375, 369]],
      },
      { ...line.timeline.objects[0], follows: 2, look: 1, behind: true, order: [[380, 4]], alpha: [[390, 0.5]] },
    ]

    const [plain, full] = trimmed(line).objects

    expect(plain).toMatchObject({ owner: 1, follows: null, look: null, behind: false, order: [], alpha: [] })
    expect(full).toMatchObject({ follows: 2, look: 1, behind: true, order: [[380, 4]], alpha: [[390, 0.5]] })
  })

  test('keeps where the players are drawn among the objects, empty for a line from before it was recorded', () => {
    const line = readFixtureLine()

    line.timeline.state['1'] = {
      ...line.timeline.state['1'],
      order: [
        [375, 0],
        [900, 2],
      ],
    }

    const [first, second] = trimmed(line).state

    expect(first?.order).toEqual([
      [375, 0],
      [900, 2],
    ])

    expect(second?.order).toEqual([])
  })

  test('reads custom art and colour swaps into named fields', () => {
    const line = readFixtureLine()

    line.timeline.playerLooks = [
      {
        customArt: [
          ['Gfx_Player.swf', 'NoCape', 2],
          ['Gfx_Luchador.swf', 'LuchadorRight', 2, true],
        ],
        colorSwaps: [[5147786, 2442343, 2]],
      },
    ]

    expect(trimmed(line).playerLooks).toEqual([
      {
        customArt: [
          { file: 'Gfx_Player.swf', name: 'NoCape', artType: 2, right: false },
          { file: 'Gfx_Luchador.swf', name: 'LuchadorRight', artType: 2, right: true },
        ],
        colorSwaps: [{ from: 5147786, to: 2442343, artType: 2 }],
      },
    ])
  })

  test('keeps the fields an event has beyond the data, and leaves out one it cannot read', () => {
    const line = readFixtureLine()

    line.timeline.events = [
      { step: 400, type: 'taunt', player: 1 },
      { step: 401, type: 'jump', player: 1, air: true },
      { step: 402, type: 'pickup', player: 1, weapon: 'Cannon' },
      { step: 403, type: 'pickup', player: 1 },
      { step: 404, type: 'hit', attacker: 2, target: 1, move: 'BaseDown', weapon: 'Unarmed', damage: 8, x: 1, y: 2 },
      {
        step: 405,
        type: 'hit',
        attacker: 3,
        target: 1,
        move: 'BaseDown',
        weapon: 'Unarmed',
        damage: 8,
        x: 1,
        y: 2,
        teamDamage: true,
      },
    ]

    expect(trimmed(line).events).toEqual([
      { step: 401, type: 'jump', player: 1, air: true },
      { step: 402, type: 'pickup', player: 1, weapon: 'Cannon' },
      {
        step: 404,
        type: 'hit',
        attacker: 2,
        target: 1,
        move: 'BaseDown',
        weapon: 'Unarmed',
        damage: 8,
        x: 1,
        y: 2,
        teamDamage: false,
      },
      {
        step: 405,
        type: 'hit',
        attacker: 3,
        target: 1,
        move: 'BaseDown',
        weapon: 'Unarmed',
        damage: 8,
        x: 1,
        y: 2,
        teamDamage: true,
      },
    ])
  })

  test('leaves out a key of state or positions that is no player slot', () => {
    const line = readFixtureLine()

    line.timeline.state.total = { ...line.timeline.state['1'] }
    line.timeline.positions.camera = { from: 0, x: [1], y: [2] }

    const timeline = trimmed(line)

    expect(timeline.state.map((state) => state.slot)).toEqual([1, 2])
    expect(timeline.positions.slots.map((track) => track.slot)).toEqual([1, 2])
  })

  test('passes the stage on as the line has it', () => {
    const line = readFixtureLine()

    line.timeline.stage = lineStage()

    expect(trimmed(line).stage).toEqual(lineStage() as never)
  })

  test('passes on a stage whose blast zones the parser could not read', () => {
    const line = readFixtureLine()
    const { blastZones: _left, ...stage } = lineStage()

    line.timeline.stage = stage

    expect(trimmed(line).stage).toEqual(stage as never)
  })

  test('leaves out a stage with a value the parser wrote as null, and keeps the rest of the timeline', () => {
    const line = readFixtureLine()
    const stage = lineStage()

    stage.respawns[0] = [null, -20.5, true] as never
    line.timeline.stage = stage

    const timeline = trimmed(line)

    expect(timeline.stage).toBeNull()
    expect(timeline.events.length).toBe(line.timeline.events.length)
    expect(timeline.state.map((state) => state.slot)).toEqual([1, 2])
  })

  test("lists each player's motion with its slot, the numbers as the line has them", () => {
    const line = readFixtureLine()

    line.timeline.motion = { ...lineMotion(), '0': lineMotion()['1'] }

    const motion = trimmed(line).motion ?? []

    expect(motion.map((player) => player.slot)).toEqual([1, 2])
    expect(motion[0]).toEqual({ slot: 1, ...lineMotion()['1'] } as never)
    expect(motion[1]?.x).toEqual([15800, null, 4])
  })

  test('passes the hitboxes on as the line has them', () => {
    const line = readFixtureLine()

    line.timeline.hitboxes = lineHitboxes()

    expect(trimmed(line).hitboxes).toEqual(lineHitboxes() as never)
  })

  test('leaves out only the field with a value that does not fit, and keeps the rest of the timeline', () => {
    const line = readFixtureLine()
    const motion = lineMotion()
    const hitboxes = lineHitboxes()

    motion['1'].x = [105, 'NaN', 7] as never
    line.timeline.motion = motion
    line.timeline.hitboxes = hitboxes

    expect(trimmed(line).motion).toBeNull()
    expect(trimmed(line).hitboxes).toEqual(lineHitboxes() as never)

    hitboxes[0]?.steps[1]?.[0]?.splice(3)
    line.timeline.motion = lineMotion()

    const timeline = trimmed(line)

    expect(timeline.hitboxes).toBeNull()
    expect(timeline.motion?.length).toBe(2)
    expect(timeline.state.map((state) => state.slot)).toEqual([1, 2])
  })

  test('leaves out only a hitbox part the parser wrote a null in, and a run left with no parts', () => {
    const line = readFixtureLine()
    const hitboxes = lineHitboxes()

    hitboxes[0]?.steps[0]?.[1]?.splice(2, 1, null as never)
    hitboxes[1]?.steps[0]?.[0]?.splice(1, 1, null as never)
    line.timeline.hitboxes = hitboxes

    expect(trimmed(line).hitboxes).toEqual([
      { player: 1, move: 'SwordNLight', from: 102, steps: [[[0, 160, 60.5, 45, 33]], [[0, 161, 60, 45, 33]]] },
    ])
  })

  test('keeps the place of the steps after a step left with no parts, and moves from past one at the start', () => {
    const line = readFixtureLine()
    const parts = (x: number | null) => [[0, x, 60, 45, 33]]

    line.timeline.hitboxes = [
      { player: 1, move: 'SwordNLight', from: 100, steps: [parts(null), parts(1), parts(null), parts(3), parts(null)] },
    ]

    expect(trimmed(line).hitboxes).toEqual([
      { player: 1, move: 'SwordNLight', from: 101, steps: [[[0, 1, 60, 45, 33]], [], [[0, 3, 60, 45, 33]]] },
    ])
  })

  test('tells how many hitbox parts it leaves out, and when no run is left', () => {
    const line = readFixtureLine()
    const dropped: Dropped[] = []
    const parts = (x: number | null) => [[0, x, 60, 45, 33]]

    line.timeline.hitboxes = [
      { player: 1, move: 'SwordNLight', from: 100, steps: [parts(null), parts(1), parts(null)] },
    ]

    trimReplayTimeline(line, 'dev-1', (entry) => dropped.push(entry))

    line.timeline.hitboxes = [{ player: 1, move: 'SwordNLight', from: 100, steps: [parts(null), [], parts(null)] }]
    trimReplayTimeline(line, 'dev-1', (entry) => dropped.push(entry))

    expect(dropped).toEqual([
      { kind: 'entries', field: 'hitboxes', count: 2, isEmptied: false },
      { kind: 'entries', field: 'hitboxes', count: 2, isEmptied: true },
    ])
  })

  test('tells of a field it drops for not fitting, and not of one the line leaves out', () => {
    const line = readFixtureLine()
    const dropped: Dropped[] = []
    const motion = lineMotion()

    motion['1'].x = [105, 'NaN', 7] as never
    line.timeline.motion = motion

    expect(trimReplayTimeline(line, 'dev-1', (entry) => dropped.push(entry))?.motion).toBeNull()
    expect(dropped).toEqual([{ kind: 'field', field: 'motion' }])
  })

  test("lists each player's hurtboxes with its slot, the numbers and untested steps as the line has them", () => {
    const line = readFixtureLine()

    line.timeline.hurtboxes = { ...lineHurtboxes(), '0': lineHurtboxes()['2'] }

    const hurtboxes = trimmed(line).hurtboxes ?? []

    expect(hurtboxes.map((player) => player.slot)).toEqual([1, 2])
    expect(hurtboxes[0]).toEqual({ slot: 1, ...lineHurtboxes()['1'] } as never)
    expect(hurtboxes[1]?.radius).toEqual([300, null, 50])
  })

  test('passes the launches on as the line has them', () => {
    const line = readFixtureLine()

    line.timeline.launches = lineLaunches()

    expect(trimmed(line).launches).toEqual(lineLaunches() as never)
  })

  test('leaves out only a launch that does not fit, and tells how many', () => {
    const line = readFixtureLine()
    const dropped: Dropped[] = []
    const [first, second, third] = lineLaunches()

    const misfits = [
      { ...second, strength: null },
      { ...second, angle: null },
      { ...second, stunMs: null },
      { ...second, victim: 0 },
      { ...second, move: null },
      { ...second, step: 50.5 },
    ]

    line.timeline.launches = [first, ...misfits, third]

    const timeline = trimReplayTimeline(line, 'dev-1', (entry) => dropped.push(entry))

    expect(timeline?.launches?.map((launch) => launch.step)).toEqual([40, 648])
    expect(dropped).toEqual([{ kind: 'entries', field: 'launches', count: 6, isEmptied: false }])
  })

  test('tells when no launch is left of the ones the line has', () => {
    const line = readFixtureLine()
    const dropped: Dropped[] = []

    line.timeline.launches = [{ ...lineLaunches()[0], victim: 'two' }]

    const timeline = trimReplayTimeline(line, 'dev-1', (entry) => dropped.push(entry))

    expect(timeline?.launches).toEqual([])
    expect(dropped).toEqual([{ kind: 'entries', field: 'launches', count: 1, isEmptied: true }])
  })

  test('drops hurtboxes or launches that do not fit on their own, tells of it, and keeps the rest', () => {
    const line = readFixtureLine()
    const dropped: Dropped[] = []
    const hurtboxes = lineHurtboxes()

    hurtboxes['1'].radius = [725, 'NaN', null, 0] as never
    line.timeline.hurtboxes = hurtboxes
    line.timeline.launches = { 0: lineLaunches()[0] }
    line.timeline.motion = lineMotion()

    const timeline = trimReplayTimeline(line, 'dev-1', (entry) => dropped.push(entry))

    expect(timeline?.hurtboxes).toBeNull()
    expect(timeline?.launches).toBeNull()
    expect(timeline?.motion?.length).toBe(2)

    expect(dropped).toEqual([
      { kind: 'field', field: 'hurtboxes' },
      { kind: 'field', field: 'launches' },
    ])
  })

  test('passes the casts on as the line has them', () => {
    const line = readFixtureLine()
    const casts = [...lineCasts(), lineExhaustedCast()]

    line.timeline.casts = casts

    expect(trimmed(line).casts).toEqual(casts)
  })

  test('leaves out only a cast that does not fit, tells how many, and points each parent at its cast again', () => {
    const line = readFixtureLine()
    const dropped: Dropped[] = []
    const casts = lineCasts()

    casts[0] = { ...casts[0], flags: null } as never
    casts[22] = { ...casts[22], player: 0 }
    line.timeline.casts = casts

    const kept = trimReplayTimeline(line, 'dev-1', (entry) => dropped.push(entry))?.casts ?? []
    const chain = kept.filter((cast) => cast.parent !== null)

    expect(kept.length).toBe(28)

    expect(chain.map((cast) => [cast.move, kept[cast.parent ?? -1]?.move])).toEqual([
      ['LanceNeutralCombo', 'LanceNeutral'],
      ['LanceNeutralMiss', 'LanceNeutralCombo'],
      ['LanceDownCombo', 'LanceDown'],
    ])

    expect(chain.map((cast) => cast.parent)).toEqual([20, 21, 24])
    expect(dropped).toEqual([{ kind: 'entries', field: 'casts', count: 2, isEmptied: false }])
  })

  test('gives a cast whose parent was left out no parent, and keeps the casts after it', () => {
    const line = readFixtureLine()
    const casts = lineCasts()

    casts[21] = { ...casts[21], step: 640.5 }
    line.timeline.casts = casts

    const kept = trimmed(line).casts ?? []

    expect(kept.map((cast) => [cast.move, cast.parent]).slice(21, 24)).toEqual([
      ['JumpCloud1', null],
      ['LanceNeutralCombo', null],
      ['LanceNeutralMiss', 22],
    ])
  })

  test('gives no parent to a cast whose parent is itself, a later cast or none in the list', () => {
    const line = readFixtureLine()
    const [first, second, third] = lineCasts()

    line.timeline.casts = [
      { ...first, parent: 0 },
      { ...second, parent: 2 },
      { ...third, parent: 30 },
    ]

    expect(trimmed(line).casts?.map((cast) => cast.parent)).toEqual([null, null, null])
  })

  test('tells when no cast is left of the ones the line has', () => {
    const line = readFixtureLine()
    const dropped: Dropped[] = []

    line.timeline.casts = [{ ...lineCasts()[0], flags: -1 }]

    const timeline = trimReplayTimeline(line, 'dev-1', (entry) => dropped.push(entry))

    expect(timeline?.casts).toEqual([])
    expect(dropped).toEqual([{ kind: 'entries', field: 'casts', count: 1, isEmptied: true }])
  })

  test('drops casts that are no list, tells of it, and keeps the rest', () => {
    const line = readFixtureLine()
    const dropped: Dropped[] = []

    line.timeline.casts = { 0: lineCasts()[0] }
    line.timeline.launches = lineLaunches()

    const timeline = trimReplayTimeline(line, 'dev-1', (entry) => dropped.push(entry))

    expect(timeline?.casts).toBeNull()
    expect(timeline?.launches?.length).toBe(3)
    expect(dropped).toEqual([{ kind: 'field', field: 'casts' }])
  })

  test('passes the shakes on, without one that does not fit', () => {
    const line = readFixtureLine()
    const dropped: Dropped[] = []

    line.timeline.shakes = [
      [40, 6],
      [48, null],
      [50, 4.5],
    ]

    const timeline = trimReplayTimeline(line, 'dev-1', (entry) => dropped.push(entry))

    expect(timeline?.shakes).toEqual([
      [40, 6],
      [50, 4.5],
    ])

    expect(dropped).toEqual([{ kind: 'entries', field: 'shakes', count: 1, isEmptied: false }])
  })

  test('passes the sidekicks on, without one that does not fit', () => {
    const line = readFixtureLine()
    const dropped: Dropped[] = []

    const sidekick = {
      slot: 1,
      file: 'Animation_Robot.swf',
      class: 'a__AnimationRobot',
      area: [-1000, -450, 2000, 1050],
      states: [[0, 'waiting']],
      animation: [[0, 0, 0, 0.5]],
      transform: [],
    }

    line.timeline.sidekicks = [
      { ...sidekick, look: 3, tint: [0, 7563118, 0.44] },
      { ...sidekick, slot: 2 },
      { ...sidekick, slot: 3, states: [[0, 'dancing']] },
    ]

    const timeline = trimReplayTimeline(line, 'dev-1', (entry) => dropped.push(entry))

    expect(timeline?.sidekicks).toMatchObject([
      { slot: 1, look: 3, tint: [0, 7563118, 0.44] },
      { slot: 2, look: null, tint: null },
    ])

    expect(dropped).toEqual([{ kind: 'entries', field: 'sidekicks', count: 1, isEmptied: false }])
  })

  test('passes the sounds on, with null for a strength or stop the line leaves out', () => {
    const line = readFixtureLine()

    line.timeline.sounds = {
      names: ['MUS_Level_Play', 'WEP_Hit_Play', 'MVT_Slide_Play'],
      played: [
        [0, 0],
        [448, 1, 20.42],
        [502, 2, null, 540],
      ],
    }

    expect(trimmed(line).sounds).toEqual({
      names: ['MUS_Level_Play', 'WEP_Hit_Play', 'MVT_Slide_Play'],
      played: [
        [0, 0, null, null],
        [448, 1, 20.42, null],
        [502, 2, null, 540],
      ],
    })
  })

  test('leaves out a sound that does not fit or names no sound', () => {
    const line = readFixtureLine()
    const dropped: Dropped[] = []

    line.timeline.sounds = {
      names: ['MVT_Jump_Play'],
      played: [
        [40, 0],
        [null, 0],
        [48, 1],
        [50, 0, 'hard'],
      ],
    }

    const timeline = trimReplayTimeline(line, 'dev-1', (entry) => dropped.push(entry))

    expect(timeline?.sounds?.played).toEqual([[40, 0, null, null]])
    expect(dropped).toEqual([{ kind: 'entries', field: 'sounds', count: 3, isEmptied: false }])
  })

  test('drops only the sounds when their list cannot be read', () => {
    const line = readFixtureLine()
    const dropped: Dropped[] = []

    line.timeline.sounds = { names: null, played: [] }

    const timeline = trimReplayTimeline(line, 'dev-1', (entry) => dropped.push(entry))

    expect(timeline?.sounds).toBeNull()
    expect(timeline?.events.length).toBe(line.timeline.events.length)
    expect(dropped).toEqual([{ kind: 'field', field: 'sounds' }])
  })

  test("passes a companion's colour on, null for any other object", () => {
    const line = readFixtureLine()

    Object.assign(line.timeline.objects[0] ?? {}, { tint: [0, 5518660, 0.24] })

    const tints = trimmed(line).objects.map(({ tint }) => tint)

    expect(tints[0]).toEqual([0, 5518660, 0.24])
    expect(tints[1]).toBeNull()
  })

  test('what an older line does not record comes out empty', () => {
    const timeline = trimmed(JSON.parse(makeLine()))

    expect(timeline).toMatchObject({
      stepZeroTime: null,
      stage: null,
      motion: null,
      hitboxes: null,
      hurtboxes: null,
      launches: null,
      casts: null,
      shakes: null,
      sidekicks: null,
      sounds: null,
      animations: [],
      playerLooks: [],
      objects: [],
      objectLooks: [],
    })

    expect(timeline.state[0]?.look).toEqual([])
    expect(timeline.state[0]?.animation).toEqual([])
  })

  test('a line without a timeline gives none', () => {
    expect(trimReplayTimeline(JSON.parse(makeLine({ queue: 'custom' })), 'dev-1')).toBeNull()
  })

  test('a line of a replay that did not play is refused', () => {
    expect(() => trimReplayTimeline(JSON.parse(makeLine({ exit: 2 })), 'dev-1')).toThrow()
  })
})
