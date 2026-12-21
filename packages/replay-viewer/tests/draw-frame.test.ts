import { describe, expect, test } from 'bun:test'
import type { ArtAdapter, ObjectDrawing, PlayerDrawing } from '../src/art-adapter'
import type { FrameInput } from '../src/draw/draw-frame'
import { drawFrame } from '../src/draw/draw-frame'
import { prepareMatch, stockPaths } from '../src/match'
import { DEFAULT_OVERLAYS } from '../src/overlays'
import { arcsOf, fakeContext, movesOf, saveDepthOf, textsOf } from './fake-canvas'
import { viewerTimeline } from './fixture'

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

describe('drawFrame', () => {
  test("draws the stage, the objects behind, then the players, in the game's order", () => {
    const calls: Call[] = []

    expect(drawFrame(frameAt(150, recordingArt(calls)))).toBe(true)
    expect(calls.map((call) => call.kind)).toEqual(['stage', 'object', 'player', 'player'])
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

  test('moves a player out of view into a bubble at the edge, drawn last and covered', () => {
    const calls: Call[] = []
    // player 2 at x 800 is right of this view, player 1 at x 0 well inside
    const view = { x: -800, y: -700, width: 1400, height: 788 }

    drawFrame(frameAt(0, recordingArt(calls), view))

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

  test('the stun ring follows the launched player while the launch arrows stay where they were hit', () => {
    const launch = { step: 300, attacker: 2, target: 1, x: 0, y: 0, angle: 45, angleAfterDi: 60, knockback: 10 }
    const source = { ...viewerTimeline(), launches: [{ ...launch, stunSteps: 30 }] }
    const overlays = { ...DEFAULT_OVERLAYS, hud: false, launches: true, stun: true }
    const frame = { ...frameAt(310, recordingArt([])), match: prepareMatch(source), overlays }

    drawFrame(frame)

    // player 1 runs right 20 units every 25 steps: at x 248 by step 310
    expect(arcsOf(frame.ctx).map(([x]) => x)).toEqual([248])
    expect(movesOf(frame.ctx).some(([x]) => x === 0)).toBe(true)
  })
})

describe('damage tags', () => {
  test('each player in play gets their name and damage over their head, in the damage colour', () => {
    const frame = frameAt(310, recordingArt([]))

    drawFrame(frame)

    const texts = textsOf(frame.ctx).map(({ text, color }) => ({ text, color }))

    expect(texts).toContainEqual({ text: '38', color: 'rgb(255, 233, 155)' })
    expect(texts.map(({ text }) => text)).toEqual(['38', 'P1', '0', 'P2'])
  })

  test('a knocked-out player has no tag, and turning the overlay off draws none', () => {
    const knockedOut = frameAt(420, recordingArt([]))

    drawFrame(knockedOut)

    expect(textsOf(knockedOut.ctx).map(({ text }) => text)).toEqual(['0', 'P2'])

    const off = { ...frameAt(310, recordingArt([])), overlays: { ...DEFAULT_OVERLAYS, hud: false } }

    drawFrame(off)

    expect(textsOf(off.ctx)).toEqual([])
  })
})

describe('the stage overlay', () => {
  test('draws the hard and soft collision lines and leaves out triggers', () => {
    const stage = {
      step: 0,
      collisionTypes: [
        [1, 'HardCollision'],
        [2, 'SoftCollision'],
        [4, 'TriggerCollision'],
      ] as Array<[number, string]>,
      collisions: [
        { type: 1, line: [0, 400, 1000, 400] as [number, number, number, number] },
        { type: 2, line: [100, 200, 300, 200] as [number, number, number, number] },
        { type: 4, line: [700, 50, 900, 50] as [number, number, number, number] },
      ],
      respawns: [],
      cameraBounds: [-1000, -800, 3000, 1600] as [number, number, number, number],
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
})
