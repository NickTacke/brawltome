import { describe, expect, test } from 'bun:test'
import type { ReplayTimeline } from '@brawltome/api-client'
import type { ArtAdapter, BubbleDrawing } from '../src/art-adapter'
import type { StillOptions } from '../src/draw/draw-still'
import { cropTo, drawStill } from '../src/draw/draw-still'
import { prepareMatch } from '../src/match'
import { overlaysWith } from '../src/overlays'
import { fakeContext, saveDepthOf, textsOf } from './support/fake-canvas'
import { viewerTimeline } from './support/fixture'

const cameraView = { x: -1000, y: -700, width: 2400, height: 1350 }

const hitStep = 300

// whether each player drawn had a tint, in the order they were drawn
type Drawn = { tinted: boolean[]; stageSteps: number[] }

function artThat(isReady: boolean, drawn: Drawn): ArtAdapter {
  return {
    drawStage: (_, stage) => {
      drawn.stageSteps.push(stage.step)
    },
    drawPlayer: (_, drawing) => {
      drawn.tinted.push(drawing.tint !== undefined)

      return isReady
    },
    drawObject: () => {},
    drawBubble: () => {},
    drawBubbleCover: () => {},
  }
}

// the first player was hit at hitStep, which the game shows as a flash
function hitTimeline(): ReplayTimeline {
  const timeline = viewerTimeline()
  const [first, ...others] = timeline.state

  if (!first) {
    throw new Error('the fixture has no players')
  }

  return { ...timeline, stepZeroTime: 0, state: [{ ...first, lastHit: [[hitStep, hitStep]] }, ...others] }
}

function drawWith(options: Partial<StillOptions>, isReady = true, size = { width: 320, height: 180 }) {
  const drawn: Drawn = { tinted: [], stageSteps: [] }
  const canvas = { ...size, clientWidth: size.width } as HTMLCanvasElement

  canvas.getContext = (() => fakeContext(canvas)) as unknown as HTMLCanvasElement['getContext']

  const source = {
    match: prepareMatch(hitTimeline()),
    art: artThat(isReady, drawn),
    cameraView,
    onError: () => {},
  }

  return { isWhole: drawStill(canvas, source, { step: 150, ...options }), drawn }
}

// a picture whose art draws a player the given way
function stillOf(drawPlayer: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = { width: 320, height: 180, clientWidth: 320 } as HTMLCanvasElement
  const context = fakeContext(canvas)
  const errors: Error[] = []

  canvas.getContext = (() => context) as unknown as HTMLCanvasElement['getContext']

  const source = {
    match: prepareMatch(hitTimeline()),
    art: { ...artThat(true, { tinted: [], stageSteps: [] }), drawPlayer },
    cameraView,
    onError: (error: Error) => {
      errors.push(error)
    },
  }

  return { source, canvas, context, errors }
}

describe('cropTo', () => {
  test('cuts the sides off a view wider than the picture, around its middle', () => {
    expect(cropTo({ x: 0, y: 0, width: 400, height: 100 }, 2)).toEqual({ x: 100, y: 0, width: 200, height: 100 })
  })

  test('cuts the top and bottom off a view taller than the picture', () => {
    expect(cropTo({ x: 0, y: 0, width: 100, height: 100 }, 2)).toEqual({ x: 0, y: 25, width: 100, height: 50 })
  })
})

describe('drawStill', () => {
  test('draws the stage at its step, and its players', () => {
    expect(drawWith({})).toEqual({ isWhole: true, drawn: { tinted: [false, false], stageSteps: [150] } })
  })

  test('has no names over its players', () => {
    const { source, canvas, context } = stillOf(() => {})

    drawStill(canvas, source, { step: 150 })

    expect(textsOf(context)).toEqual([])
  })

  test('has the names and the drawing the viewer shows when it asks for them', () => {
    const { source, canvas, context } = stillOf(() => {})
    let drawings = 0

    const shown = {
      overlays: overlaysWith({ names: true }),
      paths: undefined,
      trailSteps: 0,
      drawOverlay: () => {
        drawings += 1
      },
    }

    drawStill(canvas, { ...source, shown }, { step: 150 })

    expect([textsOf(context).length, drawings]).toEqual([0, 0])

    drawStill(canvas, { ...source, shown }, { step: 150, showOverlays: true })

    expect(textsOf(context).length).toBeGreaterThan(0)
    expect(drawings).toBe(1)
  })

  test('has a bubble for everybody out of view, for the slots asked for, or for nobody', () => {
    const bubblesWith = (showBubbles?: StillOptions['showBubbles']) => {
      const { source, canvas } = stillOf(() => {})
      const slots: number[] = []

      const art = {
        ...source.art,
        drawBubble: (_: CanvasRenderingContext2D, { slot }: BubbleDrawing) => {
          slots.push(slot)
        },
      }

      // far from where anybody is
      const view = { x: 20_000, y: 0, width: 320, height: 180 }

      drawStill(canvas, { ...source, art }, { step: 150, view, showBubbles })

      return slots
    }

    const everybody = bubblesWith()

    expect(everybody).toHaveLength(2)
    expect(bubblesWith(everybody.slice(0, 1))).toEqual(everybody.slice(0, 1))
    expect(bubblesWith(false)).toEqual([])
  })

  test('leaves the players to an overlay that asks for that', () => {
    const { isWhole, drawn } = drawWith({
      showPlayers: false,
      drawOverlay: (_, frame) => {
        frame.drawPlayer(1, 150)
      },
    })

    expect(isWhole).toBe(true)
    expect(drawn.tinted).toHaveLength(1)
  })

  test('is unfinished while art is on its way, for a player an overlay drew too', () => {
    const byOverlay = drawWith(
      {
        showPlayers: false,
        drawOverlay: (_, frame) => {
          frame.drawPlayer(1, 150)
        },
      },
      false,
    )

    expect(drawWith({}, false).isWhole).toBe(false)
    expect(byOverlay.isWhole).toBe(false)
  })

  test('draws a player without the colour of the hit when the overlay asks for that', () => {
    const { drawn } = drawWith({
      step: hitStep,
      showPlayers: false,
      drawOverlay: (_, frame) => {
        frame.drawPlayer(1, hitStep)
        frame.drawPlayer(1, hitStep, { hasTint: false })
      },
    })

    expect(drawn.tinted).toEqual([true, false])
  })

  test('draws nothing on a canvas without a size', () => {
    expect(drawWith({}, true, { width: 0, height: 0 })).toEqual({
      isWhole: false,
      drawn: { tinted: [], stageSteps: [] },
    })
  })

  test('puts the canvas back after a player, under the transform the overlay set', () => {
    const { source, canvas, context, errors } = stillOf((ctx) => {
      ctx.translate(500, 0)
    })

    const seen: number[] = []

    drawStill(canvas, source, {
      step: 150,
      showPlayers: false,
      drawOverlay: (ctx, frame) => {
        ctx.setTransform(1, 0, 0, 1, 20, 0)
        frame.drawPlayer(1, 150)
        seen.push(ctx.getTransform().e)
      },
    })

    expect(seen).toEqual([20])
    expect(saveDepthOf(context)).toBe(0)
    expect(errors).toEqual([])
  })

  test('goes on with the overlay after a player that threw', () => {
    const { source, canvas, context, errors } = stillOf(() => {
      throw new Error('no such sprite')
    })

    const answers: boolean[] = []

    drawStill(canvas, source, {
      step: 150,
      showPlayers: false,
      drawOverlay: (_, frame) => {
        answers.push(frame.drawPlayer(1, 150), frame.drawPlayer(2, 150))
      },
    })

    expect(answers).toEqual([true, true])
    expect(errors).toHaveLength(2)
    expect(saveDepthOf(context)).toBe(0)
  })
})
