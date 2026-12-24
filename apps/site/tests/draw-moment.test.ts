import { describe, expect, test } from 'bun:test'
import type { PlayerAssets, Replay, Timeline } from '@brawltome/replay-art'
import { positionAt } from '@brawltome/replay-art'
import type { Framing } from '../src/components/match/stage/draw-moment'
import { drawMoment } from '../src/components/match/stage/draw-moment'
import { readPlayback } from './match-fixtures'

// the stage holds its clock while drawMoment says the moment couldn't be drawn whole, so what it says for a player
// whose art never comes decides whether the match plays on

const timeline = readPlayback('duel-a') as Timeline
const [slot] = Object.keys(timeline.state)

// a player whose art hasn't loaded: no frame of theirs can be drawn yet. onDraw is told of each try
function playerOf(missing?: Error, playerSlot = slot, onDraw = () => {}): PlayerAssets {
  const player = {
    slot: playerSlot,
    animations: { frameCount: () => 1, frame: onDraw },
    sets: new Map(),
    ready: new Map(),
  } as unknown as PlayerAssets

  if (missing) {
    player.missing = missing
  }

  return player
}

function replayOf(player: PlayerAssets): Replay {
  return { manifest: {}, players: new Map([[slot, player]]), groups: [] } as unknown as Replay
}

// onPlace is told of the transform of each piece drawn
function canvasOf(onPlace: (...matrix: number[]) => void = () => {}): HTMLCanvasElement {
  const context = { clearRect() {}, save() {}, restore() {}, setTransform: onPlace, drawImage() {} }

  return { width: 160, height: 90, getContext: () => context } as unknown as HTMLCanvasElement
}

const canvas = canvasOf()

// the whole level in view, so no player is drawn in a bubble
const framing: Framing = { transform: [1, 0, 0, 1, 0, 0], view: { x: -1e6, y: -1e6, width: 2e6, height: 2e6 } }

// a step the fixture's first player is on stage at
const step = timeline.startStep + 600

const effect: NonNullable<Timeline['objects']>[number] = {
  from: step,
  to: step + 1,
  owner: null,
  file: 'Gfx_Test.swf',
  class: 'a_Test',
  order: [[step, 9]],
  animation: [[step, 0, 0, 1]],
  transform: [[step, 1, 0, 0, 1, 0, 0]],
}

// where a player whose art is one piece is drawn, in level units
function placesDrawnAt(at: Framing): Array<[number, number]> {
  const places: Array<[number, number]> = []
  const target = canvasOf((...matrix) => places.push([matrix[4], matrix[5]]))
  const pieceDrawn = [0, 0, 1, 1, 0, 0, 1, 0, 0]
  const frame = { draws: new Float32Array(pieceDrawn), ids: new Int32Array([0]) }
  const set = { pieces: () => new Int32Array([0, -1]), tail: () => undefined }
  const player = { ...playerOf(), info: {}, set, animations: { frameCount: () => 1, frame: () => frame } }
  const group = { json: { pieces: [[0, 0, 0, 1, 1, 0, 0, 1, 1]] }, sheets: [{}] }
  const replay = { ...replayOf(player as unknown as PlayerAssets), groups: [group], isLoaded: () => true }

  drawMoment(target, { replay: replay as unknown as Replay, timeline }, step, at, null)

  return places
}

describe('drawing a moment', () => {
  test('is not whole while a player’s art is still loading, so the clock waits for it', () => {
    expect(drawMoment(canvas, { replay: replayOf(playerOf()), timeline }, step, framing, null)).toBe(false)
  })

  test('is whole without a missing player, whose art will never come, so the clock plays on', () => {
    const player = playerOf(new Error('load replay file sheets/0000000000000000.webp: HTTP 404'))

    expect(drawMoment(canvas, { replay: replayOf(player), timeline }, step, framing, null)).toBe(true)
  })

  test('is not whole while an object’s art is still loading', () => {
    const animations = { frameCount: () => 1, frame: () => undefined }
    const player = playerOf(new Error('no art'))
    const replay = { ...replayOf(player), objects: { animations, sets: new Map([['-', {}]]) } } as unknown as Replay

    expect(drawMoment(canvas, { replay, timeline: { ...timeline, objects: [] } }, step, framing, null)).toBe(true)

    expect(drawMoment(canvas, { replay, timeline: { ...timeline, objects: [effect] } }, step, framing, null)).toBe(
      false,
    )
  })

  test('draws a player out of view in their bubble, inside the view', () => {
    const { x = 0, y = 0 } = positionAt(timeline, slot, step) ?? {}
    const inView: Framing = { ...framing, view: { x: x - 800, y: y - 450, width: 1600, height: 900 } }
    const besideThem: Framing = { ...framing, view: { x: x + 400, y: y - 450, width: 1600, height: 900 } }

    expect(placesDrawnAt(inView)).toEqual([[x, y]])

    const [[bubbleX]] = placesDrawnAt(besideThem)

    expect(bubbleX).toBeGreaterThan(besideThem.view.x)
  })

  test('draws the players and the objects over each other as the game did', () => {
    const drawn: string[] = []
    const slots = Object.keys(timeline.state)
    const players = slots.map((each) => [each, playerOf(undefined, each, () => void drawn.push(each))] as const)
    const animations = { frameCount: () => 1, frame: () => void drawn.push('object') }
    const objects = { animations, sets: new Map([['-', {}]]) }
    const replay = { manifest: {}, players: new Map(players), objects, groups: [] } as unknown as Replay

    const orderedTimeline: Timeline = {
      ...timeline,
      // the last player lowest
      state: Object.fromEntries(
        slots.map((each, index) => [each, { ...timeline.state[each], order: [[0, 10 - 2 * index]] }]),
      ),
      objects: [effect],
    }

    drawMoment(canvas, { replay, timeline: orderedTimeline }, step, framing, null)

    expect(drawn).toEqual([slots[1], 'object', slots[0]])
  })
})
