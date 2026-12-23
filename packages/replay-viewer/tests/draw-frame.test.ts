import { describe, expect, test } from 'bun:test'
import type { ReplayTimeline } from '@brawltome/api-client'
import type { ReplayHurtbox, ReplayLaunch, ReplayStage, StageGeometry } from '@brawltome/replay-core'
import type {
  ArtAdapter,
  ObjectDrawing,
  PlayerDrawing,
  ShadowDrawing,
  SidekickDrawing,
  StageDrawing,
} from '../src/art-adapter'
import { drawFrame } from '../src/draw/draw-frame'
import { drawBlastZones, drawCollisions, drawHitboxParts } from '../src/draw/draw-stage-lines'
import type { FrameInput } from '../src/draw/frame'
import { cameraFor, prepareMatch, stockPaths, wholeStageView, withPlayers } from '../src/match'
import { DEFAULT_OVERLAYS } from '../src/overlays'
import { sidekicksFor } from '../src/sidekicks'
import {
  arcsOf,
  fakeContext,
  fillsOf,
  letteringsOf,
  linesOf,
  movesOf,
  rectsOf,
  saveDepthOf,
  textsOf,
} from './fake-canvas'
import { stageWithBlastZones, timelineWithSidekick, viewerTimeline } from './fixture'

type Call = { kind: string; drawing?: PlayerDrawing | ObjectDrawing }

function recordingArt(calls: Call[], options: { isReady?: boolean } = {}): ArtAdapter {
  return {
    drawStage: () => {
      calls.push({ kind: 'stage' })
    },
    drawPlayer: (_, drawing) => {
      calls.push({ kind: 'player', drawing })

      return options.isReady ?? true
    },
    drawObject: (_, drawing) => {
      calls.push({ kind: 'object', drawing })
    },
    drawBubble: () => {
      calls.push({ kind: 'bubble' })
    },
    drawBubbleCover: () => {
      calls.push({ kind: 'cover' })
    },
  }
}

function frameAt(step: number, art: ArtAdapter, view = { x: -1000, y: -700, width: 2400, height: 1350 }): FrameInput {
  const canvas = { width: 1280, height: 720 } as HTMLCanvasElement

  return {
    ctx: fakeContext(canvas),
    match: prepareMatch(viewerTimeline()),
    art,
    step,
    view,
    width: 1280,
    height: 720,
    pixelRatio: 1,
    overlays: DEFAULT_OVERLAYS,
    trailSteps: 60,
    paths: undefined,
    drawOverlay: undefined,
    onError: () => {},
  }
}

// player 2 at x 800 is right of this view, so a bubble holds them. player 1 at x 0 is well inside
const besideSecond = { x: -800, y: -700, width: 1400, height: 788 }

// the players by slot and the objects, in the order they were drawn
function placesOf(calls: Call[]): Array<number | 'object'> {
  const drawings = calls.flatMap(({ drawing }) => (drawing ? [drawing] : []))

  return drawings.map((drawing) => ('slot' in drawing ? drawing.slot : 'object'))
}

// the hammer under, between and over the players, who have the given places in the order
function surroundedTimeline(places: [number, number], timeline = timelineWithSidekick()): ReplayTimeline {
  const objects = timeline.objects.flatMap((object) =>
    [0, 2, 4].map((order) => ({ ...object, to: 500, order: [[100, order]] satisfies Array<[number, number]> })),
  )

  const state = timeline.state.map((player, index) => ({
    ...player,
    order: [[0, places[index] ?? 0]] satisfies Array<[number, number]>,
  }))

  return { ...timeline, objects, state }
}

describe('drawFrame', () => {
  test("draws the stage, the objects behind, then the players, in the game's order", () => {
    const calls: Call[] = []

    expect(drawFrame(frameAt(150, recordingArt(calls)))).toBe(true)
    expect(calls.map((call) => call.kind)).toEqual(['stage', 'object', 'player', 'player'])
  })

  const placesDrawnAt = (step: number, change: (frame: FrameInput) => void) => {
    const calls: Call[] = []
    const frame = frameAt(step, recordingArt(calls))

    change(frame)
    drawFrame(frame)

    return placesOf(calls)
  }

  test('draws an object between two players, and the players over each other, as the game did', () => {
    const recordOrder = ({ match: { timeline } }: FrameInput) => {
      timeline.state['1'].order = [
        [0, 1],
        [150, 4],
      ]

      timeline.state['2'].order = [[0, 3]]
      timeline.objects = timeline.objects?.map((object) => ({ ...object, order: [[100, 2]] }))
    }

    expect(placesDrawnAt(149, recordOrder)).toEqual([1, 'object', 2])
    expect(placesDrawnAt(150, recordOrder)).toEqual(['object', 2, 1])
  })

  test('draws an object over every player when only that is recorded', () => {
    const putInFront = ({ match: { timeline } }: FrameInput) => {
      timeline.objects = timeline.objects?.map((object) => ({ ...object, behind: false }))
    }

    expect(placesDrawnAt(150, putInFront)).toEqual([1, 2, 'object'])
  })

  test('says the frame is not whole while an object under, between or over the players is loading', () => {
    const isWholeWithout = (index: number) => {
      const art = { ...recordingArt([]), drawObject: (_: unknown, drawing: ObjectDrawing) => drawing.index !== index }

      return drawFrame({ ...frameAt(150, art), match: prepareMatch(surroundedTimeline([1, 3])) })
    }

    expect([0, 1, 2, 3].map(isWholeWithout)).toEqual([false, false, false, true])
  })

  test('draws the objects of a match without players once', () => {
    const removePlayers = ({ match: { timeline } }: FrameInput) => {
      timeline.state = {}
      timeline.objects = timeline.objects?.flatMap((object) => [object, object])
    }

    expect(placesDrawnAt(150, removePlayers)).toEqual(['object', 'object'])
  })

  test('draws the shadows on the stage, under everything that casts one', () => {
    const calls: Call[] = []
    const shadows: ShadowDrawing[] = []

    const art: ArtAdapter = {
      ...recordingArt(calls),
      drawShadow: (_, shadow) => {
        calls.push({ kind: 'shadow' })
        shadows.push(shadow)
      },
    }

    const frame = frameAt(150, art)
    const floor = { fromX: -5000, fromY: 1, toX: 5000, toY: 1, isSoft: false, kind: 'HardCollision' }

    frame.match.timeline.stage = { cameraBounds: frame.match.bounds, platforms: [floor] }
    drawFrame(frame)

    expect(calls.map((call) => call.kind)).toEqual([
      'stage',
      'shadow',
      'shadow',
      'shadow',
      'object',
      'player',
      'player',
    ])

    expect(shadows[0]).toMatchObject({ fromY: 1, toY: 1, scale: 1280 / 2400, step: 150 })
  })

  test('tells the stage the step, also between two', () => {
    const steps: number[] = []

    const art: ArtAdapter = {
      ...recordingArt([]),
      drawStage: (_, stage) => {
        steps.push(stage.step)
      },
    }

    drawFrame(frameAt(150.5, art))

    expect(steps).toEqual([150.5])
  })

  test('hands the adapter everything it needs to draw a player', () => {
    const calls: Call[] = []

    drawFrame(frameAt(310, recordingArt(calls)))

    expect(calls.find((call) => call.kind === 'player')?.drawing).toMatchObject({
      slot: 1,
      color: '#e5484d',
      animation: { index: 0, class: 'a__Animation', name: 'Run', frame: 155 },
      look: undefined,
      facingRight: true,
      weapon: 'Sword',
      x: 248,
      y: 0,
      scale: 1280 / 2400,
      inBubble: false,
      step: 310,
      state: { damage: 37.5, stocks: 3, hitstun: true, input: [] },
    })
  })

  test("hands an object its animation, class and owner's colour", () => {
    const calls: Call[] = []

    drawFrame(frameAt(150, recordingArt(calls)))

    expect(calls.find((call) => call.kind === 'object')?.drawing).toMatchObject({
      index: 0,
      animation: { class: 'a__AnimationWeaponHammer', name: 'Thrown', frame: 50 },
      className: 'a__AnimationWeaponHammer',
      matrix: [1, 0, 0, 1, 250, -100],
      behind: true,
      owner: 1,
      ownerColor: '#e5484d',
    })
  })

  test('holds a frame on the last when the adapter knows the frame count', () => {
    const calls: Call[] = []
    const art = { ...recordingArt(calls), frameCount: () => 10 }

    drawFrame(frameAt(310, art))

    const player = calls.find((call) => call.kind === 'player')?.drawing

    expect(player?.animation.frame).toBe(9)
  })

  test('holds an object on its last frame too', () => {
    const calls: Call[] = []
    const frameCount = (_: unknown, kind: string) => (kind === 'object' ? 10 : undefined)

    drawFrame(frameAt(150, { ...recordingArt(calls), frameCount }))

    expect(calls.find((call) => call.kind === 'object')?.drawing?.animation.frame).toBe(9)
  })

  test('moves a player out of view into a bubble at the edge, drawn last and covered', () => {
    const calls: Call[] = []

    drawFrame(frameAt(0, recordingArt(calls), besideSecond))

    expect(calls.map((call) => call.kind)).toEqual(['stage', 'player', 'bubble', 'player', 'cover'])
    expect(calls.at(-2)?.drawing).toMatchObject({ slot: 2, inBubble: true })
  })

  test('says the frame is not whole while the art is still loading', () => {
    expect(drawFrame(frameAt(10, recordingArt([], { isReady: false })))).toBe(false)
  })

  test("calls the page's own overlay last, in level units", () => {
    const calls: Call[] = []
    const frame = { ...frameAt(10, recordingArt(calls)), drawOverlay: () => calls.push({ kind: 'overlay' }) }

    drawFrame(frame)

    expect(calls.at(-1)?.kind).toBe('overlay')
  })

  test('a draw call that throws skips only itself and leaves the canvas as it found it', () => {
    const calls: Call[] = []
    const errors: Error[] = []
    const art = recordingArt(calls)
    const drawPlayer = art.drawPlayer

    art.drawPlayer = (ctx, player) => {
      if (player.slot === 1) {
        ctx.globalAlpha = 0
        throw new Error('no sprite for Run')
      }

      return drawPlayer(ctx, player)
    }

    const frame = {
      ...frameAt(150, art),
      drawOverlay: () => calls.push({ kind: 'overlay' }),
      onError: (error: Error) => errors.push(error),
    }

    expect(drawFrame(frame)).toBe(true)
    expect(calls.map((call) => call.kind)).toEqual(['stage', 'object', 'player', 'overlay'])
    expect(calls[2]?.drawing).toMatchObject({ slot: 2 })
    expect(errors.map((error) => error.message)).toEqual(['no sprite for Run'])
    expect(saveDepthOf(frame.ctx)).toBe(0)
  })

  test("the path overlay draws each player's current stock only", () => {
    const match = prepareMatch(viewerTimeline())
    const overlays = { ...DEFAULT_OVERLAYS, path: true }

    const pathStarts = (step: number) => {
      const frame = { ...frameAt(step, recordingArt([])), overlays, paths: stockPaths(match) }

      drawFrame(frame)

      return movesOf(frame.ctx).map(([x]) => x)
    }

    // player 1 runs right 20 units every 25 steps; KO'd at 400, respawned at 450, first sampled in play at 475
    expect(pathStarts(300)).toEqual([0, 800])
    expect(pathStarts(500)).toEqual([380, 800])
  })

  test('an animation index the timeline has no name for draws like a missing animation', () => {
    const calls: Call[] = []
    const source = viewerTimeline()

    const broken = {
      ...source,
      state: source.state.map((state) => (state.slot === 1 ? { ...state, animation: [[0, 99, 0, 1]] } : state)),
    } satisfies typeof source

    const art = { ...recordingArt(calls), frameCount: () => 10 }

    drawFrame({ ...frameAt(10, art), match: prepareMatch(broken) })

    expect(calls.find((call) => call.kind === 'player')?.drawing?.animation).toMatchObject({ index: 99, name: '' })
  })

  test('scale is in screen pixels, so lines keep their size on a 2x screen', () => {
    const calls: Call[] = []

    drawFrame({ ...frameAt(10, recordingArt(calls)), width: 2560, height: 1440, pixelRatio: 2 })

    expect(calls.find((call) => call.kind === 'player')?.drawing?.scale).toBe(1280 / 2400)
  })

  test('a screen shake moves the level and everyone on it, but not the view the backdrop is drawn from', () => {
    const frames: StageDrawing[] = []

    const art: ArtAdapter = {
      ...recordingArt([]),
      drawStage: (_, frame) => {
        frames.push(frame)
      },
    }

    const match = prepareMatch({ ...viewerTimeline(), shakes: [[100, 20]] })
    const drawAt = (step: number, isShaking: boolean) => drawFrame({ ...frameAt(step, art), match, isShaking })

    drawAt(100, false)
    drawAt(100, true)
    drawAt(130, true)

    const [still, shaken, after] = frames.map((frame) => frame.levelToCanvas)
    const moved = Math.hypot((shaken?.[4] ?? 0) - (still?.[4] ?? 0), (shaken?.[5] ?? 0) - (still?.[5] ?? 0))

    // 21 of the game's pixels, on a canvas 1280 of its 1920 wide
    expect(moved).toBeCloseTo(14)
    expect(shaken?.slice(0, 4)).toEqual(still?.slice(0, 4))
    expect(after).toEqual(still)
    expect(frames[1]?.view).toEqual(frames[0]?.view)
  })

  test('the stun ring follows the launched player while the launch arrow stays where they were hit', () => {
    const match = prepareMatch({ ...viewerTimeline(), launches: [launchOf({ angle: 90 })] })
    const overlays = { ...DEFAULT_OVERLAYS, hud: false, launches: true, stun: true }
    const frame = { ...frameAt(310, recordingArt([])), match, overlays }

    drawFrame(frame)

    // player 1 runs right 20 units every 25 steps: at x 240 when hit at step 300, at x 248 by step 310
    expect(arcsOf(frame.ctx).map(([x]) => x)).toEqual([248])
    // from the middle of the body, 80 over the feet, straight up (y down) and 40 + 2 per unit of strength long
    expect(movesOf(frame.ctx)[0]).toEqual([240, -80])
    expect(linesOf(frame.ctx)[0]).toEqual([240, -160])
  })

  test("the stun ring ends with the launch's stun, though the hitstun the timeline records goes on", () => {
    // 160 ms of stun is 10 steps; player 1's hitstun runs from 300 to 320
    const match = prepareMatch({ ...viewerTimeline(), launches: [launchOf({ stunMs: 160 })] })
    const overlays = { ...DEFAULT_OVERLAYS, hud: false, stun: true }
    const during = { ...frameAt(310, recordingArt([])), match, overlays }
    const after = { ...frameAt(312, recordingArt([])), match, overlays }

    drawFrame(during)
    drawFrame(after)

    expect(arcsOf(during.ctx)).toHaveLength(1)
    expect(arcsOf(after.ctx)).toEqual([])
  })

  test('without launches, a dashed ring shows while a player is in hitstun', () => {
    const overlays = { ...DEFAULT_OVERLAYS, hud: false, stun: true }
    const during = { ...frameAt(310, recordingArt([])), overlays }
    const after = { ...frameAt(321, recordingArt([])), overlays }

    drawFrame(during)
    drawFrame(after)

    expect(arcsOf(during.ctx)).toEqual([[248, -80]])
    expect(arcsOf(after.ctx)).toEqual([])
  })

  test('a launch DI turned draws its angle before DI too, and the stun ring goes once the stun ends', () => {
    const launch = launchOf({ angle: 0, angleBeforeDi: 90, di: 'right' })
    const match = prepareMatch({ ...viewerTimeline(), launches: [launch] })
    const overlays = { ...DEFAULT_OVERLAYS, hud: false, launches: true }
    const frame = { ...frameAt(305, recordingArt([])), match, overlays }

    drawFrame(frame)

    const tips = linesOf(frame.ctx).filter((_, index) => index % 3 === 0)

    expect(tips).toEqual([
      [240, -160],
      [320, -80],
    ])

    // 336 ms of stun is 21 steps, so it is over by step 322 and the hitstun the timeline records ended at 320
    const after = { ...frameAt(322, recordingArt([])), match, overlays: { ...overlays, stun: true } }

    drawFrame(after)

    expect(arcsOf(after.ctx)).toEqual([])
  })

  test('a launch DI barely turned, across 180 degrees, draws one arrow', () => {
    const launch = launchOf({ angle: -179.9, angleBeforeDi: 179.9, di: 'left' })
    const match = prepareMatch({ ...viewerTimeline(), launches: [launch] })
    const overlays = { ...DEFAULT_OVERLAYS, hud: false, launches: true }
    const frame = { ...frameAt(305, recordingArt([])), match, overlays }

    drawFrame(frame)

    expect(linesOf(frame.ctx)).toHaveLength(3)
  })

  test("draws each tested player's hurtbox, a capsule with a round end at each end of its line", () => {
    const hurtboxes: ReplayHurtbox[] = [
      {
        slot: 1,
        from: 310,
        x: [2480, null],
        y: [-500, null],
        lineX: [0, null],
        lineY: [-600, null],
        radius: [600, null],
      },
    ]

    const match = prepareMatch({ ...viewerTimeline(), hurtboxes })
    const overlays = { ...DEFAULT_OVERLAYS, hud: false, hurtboxes: true }
    const tested = { ...frameAt(310, recordingArt([])), match, overlays }
    const untested = { ...frameAt(311, recordingArt([])), match, overlays }

    drawFrame(tested)
    drawFrame(untested)

    expect(arcsOf(tested.ctx)).toEqual([
      [248, -110],
      [248, -50],
    ])

    expect(arcsOf(untested.ctx)).toEqual([])
  })
})

function launchOf(overrides: Partial<ReplayLaunch>): ReplayLaunch {
  return {
    step: 300,
    attacker: 2,
    victim: 1,
    move: 'SwordNLight',
    strength: 20,
    angle: 45,
    stunMs: 336,
    di: '',
    angleBeforeDi: null,
    ...overrides,
  }
}

test("hands on the level's colour an object carries", () => {
  const calls: Call[] = []
  const timeline = viewerTimeline()
  const [object] = timeline.objects
  const match = prepareMatch({ ...timeline, objects: [{ ...object, tint: [0, 0x64c832, 0.5] }] })

  drawFrame({ ...frameAt(150, recordingArt(calls)), match })

  expect(calls.find((call) => call.kind === 'object')?.drawing).toMatchObject({
    tint: { multiply: [0.5, 0.5, 0.5], add: [50, 100, 25] },
  })
})

describe('the sidekicks', () => {
  type Shown = { kinds: string[]; drawings: SidekickDrawing[]; isWhole: boolean }

  const drawnAt = (step: number, changes: Partial<ArtAdapter> = {}, input: Partial<FrameInput> = {}): Shown => {
    const calls: Call[] = []
    const drawings: SidekickDrawing[] = []
    const match = prepareMatch(timelineWithSidekick())

    const art: ArtAdapter = {
      ...recordingArt(calls),
      drawBackground: () => {
        calls.push({ kind: 'background' })
      },
      drawSidekick: (_, drawing) => {
        calls.push({ kind: 'sidekick' })
        drawings.push(drawing)
      },
      ...changes,
    }

    const isWhole = drawFrame({ ...frameAt(step, art), match, sidekicks: sidekicksFor(match, undefined), ...input })

    return { kinds: calls.map((call) => call.kind), drawings, isWhole }
  }

  test('one that waits flies between the background and the level', () => {
    const { kinds, drawings } = drawnAt(300)

    expect(kinds).toEqual(['background', 'sidekick', 'stage', 'player', 'player'])
    expect(drawings[0]).toMatchObject({ slot: 1, state: 'waiting', stepsInState: 300, className: 'a__AnimationRobot' })
    expect(drawings[0]?.animation).toEqual({ index: 1, class: 'a__AnimationRobot', name: 'Ready', frame: 0 })
    expect(drawings[0]?.tint).toBeDefined()
  })

  test('flies over the level of art that draws both in one', () => {
    expect(drawnAt(300, { drawBackground: undefined }).kinds).toEqual(['stage', 'sidekick', 'player', 'player'])
  })

  test('one that carries its player is right under them, in its own colours', () => {
    const { kinds, drawings } = drawnAt(440)

    expect(kinds.slice(0, 3)).toEqual(['background', 'stage', 'sidekick'])
    expect(drawings[0]).toMatchObject({ state: 'carrying', tint: undefined, matrix: [1, 0, 0, 1, 1312.5, -550] })
  })

  test('one that flies across is over the players', () => {
    const timeline = timelineWithSidekick()
    const [sidekick] = timeline.sidekicks ?? []
    const match = prepareMatch({ ...timeline, sidekicks: [{ ...sidekick, states: [[425, 'passing']] }] })
    const { kinds } = drawnAt(440, {}, { match, sidekicks: sidekicksFor(match, undefined) })

    expect(kinds).toEqual(['background', 'stage', 'player', 'sidekick'])
  })

  const passingFrom = (step: number, timeline: ReplayTimeline): ReplayTimeline => {
    const states: Array<[number, 'passing']> = [[step, 'passing']]

    return { ...timeline, sidekicks: timeline.sidekicks?.map((sidekick) => ({ ...sidekick, states })) ?? null }
  }

  const drawnIn = (timeline: ReplayTimeline, step: number, view = frameAt(step, recordingArt([])).view) => {
    const match = prepareMatch(timeline)

    return drawnAt(step, {}, { match, sidekicks: sidekicksFor(match, undefined), view }).kinds.slice(2)
  }

  test('one that carries its player is over what lies under every player', () => {
    const kinds = drawnIn(surroundedTimeline([3, 1]), 440)

    expect(kinds).toEqual(['object', 'sidekick', 'player', 'object', 'object'])
  })

  test('one that flies across is under what lies over every player', () => {
    const kinds = drawnIn(passingFrom(100, surroundedTimeline([1, 3])), 150)

    expect(kinds).toEqual(['object', 'player', 'object', 'player', 'sidekick', 'object'])
  })

  test('go by the players who are drawn, not by one who is knocked out', () => {
    const kinds = drawnIn(passingFrom(425, surroundedTimeline([3, 1])), 440)

    expect(kinds).toEqual(['object', 'player', 'sidekick', 'object', 'object'])
  })

  test('go by the players in the level, not by one in a bubble', () => {
    const kinds = drawnIn(passingFrom(100, surroundedTimeline([1, 3])), 150, besideSecond)

    expect(kinds).toEqual(['object', 'player', 'sidekick', 'object', 'object', 'bubble', 'player', 'cover'])
  })

  test('keep what lies over every player over them with nobody in the level', () => {
    const kinds = drawnIn(passingFrom(425, surroundedTimeline([1, 3])), 440, besideSecond)

    expect(kinds).toEqual(['object', 'object', 'sidekick', 'object', 'bubble', 'player', 'cover'])
  })

  test('are left out until they are asked for, for art without them and with the stage alone', () => {
    expect(drawnAt(300, {}, { sidekicks: undefined }).kinds).not.toContain('sidekick')
    expect(drawnAt(300, { drawSidekick: undefined }).kinds).not.toContain('sidekick')
    expect(drawnAt(300, {}, { hasPlayers: false }).kinds).toEqual(['background', 'stage'])
  })

  test('hold the frame while their art is on its way', () => {
    expect(drawnAt(300).isWhole).toBe(true)
    expect(drawnAt(300, { drawSidekick: () => false }).isWhole).toBe(false)
    expect(drawnAt(440, { drawSidekick: () => false }).isWhole).toBe(false)
  })

  test('are played once for each camera', () => {
    const match = prepareMatch(timelineWithSidekick())
    const camera = cameraFor(match, 1, 16 / 9)

    expect(sidekicksFor(match, camera)).toBe(sidekicksFor(match, camera))
    expect(sidekicksFor(match, undefined)).toBe(sidekicksFor(match, undefined))
    expect(sidekicksFor(match, camera)).not.toBe(sidekicksFor(match, undefined))
    expect(sidekicksFor(match, undefined, true)).not.toBe(sidekicksFor(match, undefined))
  })

  // the view it is let go in decides where it flies on from
  test.each(['camera', 'whole stage', 'blast zones'] as const)(
    'let go of their player without a jump by the %s',
    (by) => {
      const match = prepareMatch({ ...timelineWithSidekick(), stage: stageWithBlastZones })
      const camera = by === 'camera' ? cameraFor(match, 1, 16 / 9) : undefined
      const hasBlastZones = by === 'blast zones'
      const view = camera?.at(450) ?? wholeStageView(match, hasBlastZones)
      const [first] = sidekicksFor(match, camera, hasBlastZones).at(450, view)

      // by as much as it flies back to its area in a step
      expect(Math.hypot((first?.matrix[4] ?? 0) - 1800, (first?.matrix[5] ?? 0) + 700)).toBeLessThan(40)
    },
  )
})

describe('the names over players', () => {
  const withNames = { ...DEFAULT_OVERLAYS, names: true }

  const namedFrame = (step: number, view?: FrameInput['view'], calls: Call[] = []): FrameInput => ({
    ...frameAt(step, recordingArt(calls), view),
    overlays: withNames,
  })

  const namesOf = (frame: FrameInput) => {
    drawFrame(frame)

    return textsOf(frame.ctx).map(({ text }) => text)
  }

  // where the foot of each name's middle stands on the canvas, and how large it is
  const placesOf = (frame: FrameInput) => {
    drawFrame(frame)

    return letteringsOf(frame.ctx)
      .filter(({ kind }) => kind === 'fill')
      .map(({ transform: [scale, , , , x, y] }) => ({ scale, x, y }))
  }

  test('each player in play gets their short name', () => {
    const frame = namedFrame(310)
    const match = withPlayers(frame.match, [{ slot: 1, name: 'TTM | HAKAI' }, { slot: 2 }])

    expect(namesOf({ ...frame, match })).toEqual(['HAK', 'P2'])
  })

  test("are whole with an arrow in the player's colour while the page asks for full names", () => {
    const frame = namedFrame(310)
    const players = [{ slot: 1, name: 'TTM | HAKAI', color: '#ff8800' }, { slot: 2 }]
    const match = withPlayers(frame.match, players)
    const arrows = () => fillsOf(frame.ctx).filter(({ color }) => color === '#ff8800')

    expect(namesOf({ ...frame, match })).toEqual(['HAK', 'P2'])
    expect(arrows()).toHaveLength(0)

    const full = { ...namedFrame(310), match, hasFullNames: true }

    expect(namesOf(full)).toEqual(['TTM | HAKAI', 'P2'])
    expect(fillsOf(full.ctx).filter(({ color }) => color === '#ff8800')).toHaveLength(1)

    const top = movesOf(full.ctx)[0]?.[1] ?? 0
    const [corner, tip] = linesOf(full.ctx)

    // under the letters and pointing down, at the player
    expect(top).toBeGreaterThan(0)
    expect(corner?.[1]).toBe(top)
    expect(tip?.[1]).toBeGreaterThan(top)
    expect(tip?.[0]).toBe(0)
  })

  test('a full name over a bubble has no arrow, since the bubble has its own', () => {
    const frame = { ...namedFrame(0, besideSecond), hasFullNames: true }

    const match = withPlayers(frame.match, [
      { slot: 1, color: '#ff8800' },
      { slot: 2, color: '#0088ff' },
    ])

    drawFrame({ ...frame, match })

    const colors = fillsOf(frame.ctx).map(({ color }) => color)

    expect(colors).toContain('#ff8800')
    expect(colors).not.toContain('#0088ff')
  })

  test('a knocked-out player has none until they are carried back in', () => {
    expect(namesOf(namedFrame(420))).toEqual(['P2'])
    expect(namesOf(namedFrame(452))).toEqual(['P1', 'P2'])
  })

  test('nobody has one until the page or the viewer turns them on', () => {
    expect(namesOf({ ...namedFrame(310), overlays: DEFAULT_OVERLAYS })).toEqual([])
  })

  test('a player carried back in has none while they are over the stage', () => {
    // the other one is in play up there, so theirs waits at the edge
    expect(namesOf(namedFrame(452, { x: -1000, y: 100, width: 2400, height: 1350 }))).toEqual(['P2'])
  })

  test("are white in a thin teal edge, whatever the player's colour", () => {
    const frame = namedFrame(310)

    drawFrame(frame)

    const look = letteringsOf(frame.ctx).map(({ kind, color, font, lineWidth }) => ({ kind, color, font, lineWidth }))
    const font = '700 47px system-ui, sans-serif'
    const edge = { kind: 'stroke' as const, color: '#20707f', font, lineWidth: 5 }
    const letters = { kind: 'fill' as const, color: '#ecfefe', font, lineWidth: 5 }

    expect(look).toEqual([edge, letters, edge, letters])
  })

  test('stand over the head as part of the level, so they follow the camera', () => {
    const [far] = placesOf(namedFrame(0))
    const [near] = placesOf(namedFrame(0, { x: -600, y: -400, width: 1200, height: 675 }))
    const farScale = 1280 / 2400
    const nearScale = 1280 / 1200

    expect(far).toEqual({ scale: farScale, x: 1000 * farScale, y: expect.closeTo((700 - 216) * farScale) })
    expect(near).toEqual({ scale: nearScale, x: 600 * nearScale, y: expect.closeTo((400 - 216) * nearScale) })
  })

  test('stand over the bubble of a player out of view, and lie over it', () => {
    const calls: Call[] = []
    const frame = namedFrame(0, besideSecond, calls)

    frame.ctx.fillText = (text: string) => {
      calls.push({ kind: text })
    }

    const [, inBubble] = placesOf(namedFrame(0, besideSecond))

    drawFrame(frame)

    expect(calls.map((call) => call.kind).slice(-3)).toEqual(['cover', 'P1', 'P2'])
    expect(inBubble?.x).toBeLessThan(1280)
  })

  test('of players on one spot stand one over the other', () => {
    const timeline = viewerTimeline()
    const [first] = timeline.positions.slots

    if (!first) {
      throw new Error('the fixture has no first player')
    }

    timeline.positions.slots = [first, { ...first, slot: 2 }]

    const [upper, lower] = placesOf({ ...namedFrame(0), match: prepareMatch(timeline) })
    const apart = Math.abs((upper?.y ?? 0) - (lower?.y ?? 0))

    expect(upper?.x).toBe(lower?.x)
    expect(apart).toBeGreaterThan(38 * (1280 / 2400))

    const [upperFull, lowerFull] = placesOf({ ...namedFrame(0), match: prepareMatch(timeline), hasFullNames: true })
    const fullApart = Math.abs((upperFull?.y ?? 0) - (lowerFull?.y ?? 0))

    // the arrow under the upper one, 39 of the level's units long, lies between them
    expect(fullApart - apart).toBeCloseTo(39 * (1280 / 2400))
  })

  // how far a shake moves the level at a step, in canvas pixels
  const levelMovedAt = (step: number, match: FrameInput['match']) => {
    const matrixOf = (isShaking: boolean) => {
      let matrix: number[] = []

      const drawStage = (_: CanvasRenderingContext2D, { levelToCanvas }: StageDrawing) => {
        matrix = levelToCanvas
      }

      drawFrame({ ...namedFrame(step), match, isShaking, art: { ...recordingArt([]), drawStage } })

      return matrix
    }

    const [still, shaken] = [matrixOf(false), matrixOf(true)]

    return { x: (shaken[4] ?? 0) - (still[4] ?? 0), y: (shaken[5] ?? 0) - (still[5] ?? 0) }
  }

  test('at the top edge shake with the level, and never jump to the other side of their bubble', () => {
    const match = prepareMatch({ ...viewerTimeline(), shakes: [[100, 20]] })
    // both players just over the top
    const view = { x: -1000, y: 20, width: 2400, height: 1350 }

    for (let step = 100; step < 120; step++) {
      const still = placesOf({ ...namedFrame(step, view), match })
      const shaken = placesOf({ ...namedFrame(step, view), match, isShaking: true })
      const byShake = levelMovedAt(step, match)

      expect(Math.hypot(byShake.x, byShake.y)).toBeGreaterThan(0)

      for (const [index, { x, y }] of shaken.entries()) {
        expect(x - (still[index]?.x ?? 0)).toBeCloseTo(byShake.x)
        expect(y - (still[index]?.y ?? 0)).toBeCloseTo(byShake.y)
      }
    }
  })
})

// a context with nothing drawn on it yet
function blankContext(): CanvasRenderingContext2D {
  return frameAt(0, recordingArt([])).ctx
}

describe('the stage overlay', () => {
  test('draws the hard and soft collision lines and leaves out triggers', () => {
    const stage: ReplayStage = {
      step: 0,
      collisionTypes: [
        [1, 'HardCollision'],
        [2, 'SoftCollision'],
        [4, 'TriggerCollision'],
      ],
      collisions: [
        { type: 1, line: [0, 400, 1000, 400] },
        { type: 2, line: [100, 200, 300, 200] },
        { type: 4, line: [700, 50, 900, 50] },
      ],
      respawns: [],
      cameraBounds: [-1000, -800, 3000, 1600],
    }

    const match = prepareMatch({ ...viewerTimeline(), stage })
    const overlays = { ...DEFAULT_OVERLAYS, hud: false, stage: true }
    const frame = { ...frameAt(0, recordingArt([])), match, overlays }

    drawFrame(frame)

    expect(movesOf(frame.ctx)).toEqual([
      [0, 400],
      [100, 200],
    ])
  })

  test('draws a moving line where it is at the step, and a timed line only while it is there', () => {
    const stage: StageGeometry = {
      cameraBounds: { x: 0, y: 0, width: 1000, height: 1000 },
      platforms: [
        {
          fromX: 0,
          fromY: 500,
          toX: 100,
          toY: 500,
          isSoft: false,
          moves: [
            [10, 0, 500, 100, 500],
            [20, 200, 500, 300, 500],
          ],
        },
        { fromX: 400, fromY: 600, toX: 500, toY: 600, isSoft: true, fromStep: 0, toStep: 14 },
      ],
    }

    const ctx = blankContext()

    drawCollisions(ctx, stage, 15, 1)

    expect(movesOf(ctx)).toEqual([[100, 500]])
  })

  test('draws the inner blast zone, and the outer one past each side that is not hard', () => {
    const zones = { x: -100, y: -50, width: 200, height: 100, extra: 20 }

    const drawn = (extra: Partial<typeof zones> & { hardLeft?: boolean; softTop?: boolean }) => {
      const ctx = blankContext()

      drawBlastZones(ctx, { ...zones, ...extra }, 1)

      return rectsOf(ctx).map((rect) => rect.box)
    }

    expect(drawn({})).toEqual([
      [-100, -50, 200, 100],
      [-120, -50, 240, 100],
    ])

    expect(drawn({ hardLeft: true, softTop: true })).toEqual([
      [-100, -50, 200, 100],
      [-100, -70, 220, 120],
    ])

    expect(drawn({ extra: 0 })).toEqual([[-100, -50, 200, 100]])
  })

  test('draws each hitbox part as the capsule that fits it, in its owner colour', () => {
    const ctx = blankContext()

    const parts = [
      { slot: 1, x: 100, y: 200, radiusX: 40, radiusY: 10 },
      { slot: 2, x: 0, y: 0, radiusX: 0, radiusY: 10 },
    ]

    drawHitboxParts(ctx, parts, new Map([[1, '#ff0000']]), 1)

    expect(rectsOf(ctx)).toEqual([{ kind: 'roundRect', box: [60, 190, 80, 20, 10], color: '#ff0000' }])
  })
})

describe('players drawn as portraits', () => {
  // player 1 swings from step 150 to 160, player 2 is in hitstun from 200 to 210
  function fightTimeline() {
    const timeline = viewerTimeline()
    const [one, two] = timeline.state

    if (!one || !two) {
      throw new Error('the fixture has two players')
    }

    one.move = [
      [150, 'SwordSide'],
      [160, ''],
    ]

    two.hitstun = [
      [200, true],
      [210, false],
    ]

    timeline.hitboxes = [{ player: 1, move: 'SwordSide', from: 150, steps: [[[0, 100, -50, 40, 20]]] }]

    return timeline
  }

  const fightAt = (step: number, art: ArtAdapter, over: Partial<FrameInput> = {}): FrameInput => ({
    ...frameAt(step, art),
    match: prepareMatch(fightTimeline()),
    arePortraits: true,
    ...over,
  })

  const playersOf = (calls: Call[]) =>
    calls.filter((call) => call.kind === 'player').map((call) => call.drawing as PlayerDrawing)

  const slotsOf = (calls: Call[]) => playersOf(calls).map((player) => player.slot)

  test('lays the reach of a move under the players, since a portrait shows no move', () => {
    const reachWhenDrawn: number[] = []
    const input = fightAt(150, recordingArt([]))
    const reach = () => fillsOf(input.ctx).filter((fill) => fill.alpha === 0.5)

    input.art = {
      ...input.art,
      drawPlayer: () => {
        reachWhenDrawn.push(reach().length)
      },
    }

    drawFrame(input)

    expect(reach()).toEqual([{ color: '#e5484d', alpha: 0.5 }])
    expect(reachWhenDrawn).toEqual([1, 1])
  })

  test('draws no reach for art that shows the move itself, nor twice under the hitboxes overlay', () => {
    const withArt = fightAt(150, recordingArt([]), { arePortraits: false })
    const withOverlay = fightAt(150, recordingArt([]), { overlays: { ...DEFAULT_OVERLAYS, hitboxes: true } })

    drawFrame(withArt)
    drawFrame(withOverlay)

    expect(fillsOf(withArt.ctx).filter((fill) => fill.alpha === 0.5)).toEqual([])
    expect(fillsOf(withOverlay.ctx).filter((fill) => fill.alpha === 0.5)).toEqual([])
    expect(fillsOf(withOverlay.ctx).filter((fill) => fill.alpha === 0.25)).toHaveLength(1)
  })

  test('draws whoever acts over the rest and whoever was hit under them, each at their own place', () => {
    const swinging: Call[] = []
    const hit: Call[] = []
    const idle: Call[] = []
    const asArt: Call[] = []

    drawFrame(fightAt(155, recordingArt(swinging)))
    drawFrame(fightAt(205, recordingArt(hit)))
    drawFrame(fightAt(250, recordingArt(idle)))
    drawFrame(fightAt(155, recordingArt(asArt), { arePortraits: false }))

    expect(slotsOf(swinging)).toEqual([2, 1])
    expect(slotsOf(hit)).toEqual([2, 1])
    expect(slotsOf(idle)).toEqual([1, 2])
    expect(slotsOf(asArt)).toEqual([1, 2])
    expect(playersOf(swinging)[1]).toMatchObject({ slot: 1, x: 124, y: 0 })
  })

  test('keeps the objects under or over every portrait', () => {
    const placesWith = (behind: boolean) => {
      const calls: Call[] = []
      const frame = fightAt(155, recordingArt(calls))

      frame.match.timeline.objects = frame.match.timeline.objects?.map((object) => ({ ...object, behind }))
      drawFrame(frame)

      return placesOf(calls)
    }

    expect(placesWith(true)).toEqual(['object', 2, 1])
    expect(placesWith(false)).toEqual([2, 1, 'object'])
  })
})

describe('a player the page draws over a match that never waits for its art', () => {
  // art over a stand-in: it always says a player is whole, and keeps a second path for pictures of a moment
  function waitlessArt(isLegendThere: boolean) {
    const playing: Call[] = []
    const pictured: PlayerDrawing[] = []

    const art: FrameInput['art'] = {
      ...recordingArt(playing),
      forStills: {
        drawPlayer: (_, drawing) => {
          pictured.push(drawing)

          return isLegendThere
        },
      },
    }

    return { art, playing, pictured }
  }

  const overlaid = (art: FrameInput['art'], seen: boolean[]): FrameInput => ({
    ...frameAt(150, art),
    drawOverlay: (_, frame) => {
      seen.push(frame.drawPlayer(1, 40))
    },
  })

  test('goes through the path for pictures, so the match keeps what it drew of the player itself', () => {
    const { art, playing, pictured } = waitlessArt(true)

    drawFrame(overlaid(art, []))

    const steps = playing.filter((call) => call.kind === 'player').map((call) => (call.drawing as PlayerDrawing).step)

    expect(pictured.map((drawing) => drawing.step)).toEqual([40])
    expect(steps).toEqual([150, 150])
  })

  test('tells the page when their art is on its way, and holds no clock for it', () => {
    const { art } = waitlessArt(false)
    const seen: boolean[] = []

    expect(drawFrame(overlaid(art, seen))).toBe(true)
    expect(seen).toEqual([false])
  })
})
