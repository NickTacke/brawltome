// a sidekick with a torso for both sides, drawn as an object: its group names the other torso by the view it's seen in,
// and its own matrix says which way it faces. every animation of the game's sidekicks mirrors the torso
import { expect, test } from 'bun:test'
import type { Matrix } from '@brawltome/replay-core'
import type { Replay } from '..'
import { drawObject } from '../src/draw.ts'
import type { AnyArtGroup } from '../src/format.ts'
import { readPack } from '../src/pack.ts'
import { Animations, ArtSet } from '../src/placement.ts'
import { onePiecePose } from './one-piece-replay.ts'
import { writePack } from './pack-writer.ts'
import { readPack as readPublishedPack } from './published-reader/pack.ts'
import * as publishedPlacement from './published-reader/placement.ts'
import { published } from './readers.ts'

const READY = 0
const UNMIRRORED = 1

// each piece is told apart by where it is on its sheet
const TORSO_X = 0
const OTHER_TORSO_X = 10

const FACING_RIGHT: Matrix = [1, 0, 0, 1, 40, 60]
const FACING_LEFT: Matrix = [-1, 0, 0, 1, 40, 60]
const TILTED_LEFT: Matrix = [0.6, -0.8, -0.8, -0.6, 40, 60]

const group = {
  format: 3,
  sheets: [],
  pieces: [
    [0, TORSO_X, 0, 8, 8, 0, 0, 8, 8],
    [0, OTHER_TORSO_X, 0, 8, 8, 0, 0, 8, 8],
  ],
  bones: { a_BotTorso: [0], 'a_BotTorso@right-mirrored': [1], 'a_BotTorso@left': [1] },
  weapons: {},
} as unknown as AnyArtGroup

const animationOf = (index: number, scaleX: number) => ({
  index,
  frameCount: 1,
  frames: new Map([[0, [{ name: 'a_BotTorso', spriteFrame: 0, opacity: 1, matrix: [scaleX, 0, 0, 1, 0, 0] }]]]),
})

const pack = writePack([animationOf(READY, -1), animationOf(UNMIRRORED, 1)]).buffer

const replayWith = (set: unknown, animations: unknown) =>
  ({
    groups: [{ json: group, sheets: [{}] }],
    objects: { animations, sets: new Map([['-', set]]) },
    isLoaded: () => true,
  }) as unknown as Replay

function currentReplay(): Replay {
  const set = new ArtSet([0], () => group)
  const animations = new Animations()

  animations.add(readPack(pack), set)

  return replayWith(set, animations)
}

function publishedReplay(): Replay {
  const set = new publishedPlacement.ArtSet([0], () => group)
  const animations = new publishedPlacement.Animations()

  animations.add(readPublishedPack(pack), set)

  return replayWith(set, animations)
}

// torsoDrawn is where on its sheet the torso is that's drawn
function torsoDrawn(animationIndex: number, matrix: Matrix, replay = currentReplay(), draw = drawObject): number[] {
  const drawn: number[] = []

  const context = {
    save() {},
    restore() {},
    setTransform() {},
    globalAlpha: 1,
    drawImage: (_sheet: unknown, x: number) => drawn.push(x),
  } as unknown as CanvasRenderingContext2D

  draw(context, replay, { ...onePiecePose, animationIndex, matrix }, [1, 0, 0, 1, 0, 0])

  return drawn
}

test('shows the other torso while it faces right, where the animation mirrors it', () => {
  expect(torsoDrawn(READY, FACING_RIGHT)).toEqual([OTHER_TORSO_X])
  expect(torsoDrawn(READY, FACING_LEFT)).toEqual([TORSO_X])
})

test('shows the other torso while it faces left, where the animation leaves it as it is', () => {
  expect(torsoDrawn(UNMIRRORED, FACING_RIGHT)).toEqual([TORSO_X])
  expect(torsoDrawn(UNMIRRORED, FACING_LEFT)).toEqual([OTHER_TORSO_X])
})

test('goes by the mirroring, not by the turn, of one that is tilted', () => {
  expect(torsoDrawn(READY, TILTED_LEFT)).toEqual([TORSO_X])
})

test('is drawn with one torso either way by the reader published viewers bundle', () => {
  const replay = publishedReplay()

  expect(torsoDrawn(READY, FACING_RIGHT, replay, published.drawObject)).toEqual([TORSO_X])
  expect(torsoDrawn(READY, FACING_LEFT, replay, published.drawObject)).toEqual([TORSO_X])
})
