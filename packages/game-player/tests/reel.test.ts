import { beforeEach, expect, mock, test } from 'bun:test'
import { STEP_MS } from '../src/game/pace'
import type { Moment } from '../src/picture/between-steps'
import type { GameArt } from '../src/picture/game-art'
import { createLookReader } from '../src/picture/match-of-look'
import { createRecording } from '../src/player/recording'
import type { Reel } from '../src/player/reel'
import { createReel } from '../src/player/reel'
import { lookAt } from './support/look'

const names = {
  cameraBounds: { x: 0, y: 0, width: 9, height: 9 },
  animations: [],
  objectAnimations: [],
  objectLooks: [],
  bytes: {},
}

const reader = createLookReader(names, [])
const steps = 40
const pressedAt = 10

const combo = {
  id: 'one',
  weapon: 'Sword',
  damage: 0,
  inputs: ['dlight'],
  moves: ['dlight'],
  trueAt: [0],
  presses: [{ at: pressedAt, until: pressedAt + 3, buttons: 130 }],
  looks: Array.from({ length: steps }, (_, step) => lookAt({ step })),
}

const art: GameArt = {
  art: { drawPlayer: () => true, loadAnimations: async () => {} },
  reader,
  loadMatches: async () => {},
  loadWeapon: async () => {},
  loadRest: async () => {},
}

const filmed = { recording: createRecording(combo, reader), art }
const show = mock((_: Moment) => {})
const cut = mock()
const onLit = mock((_: readonly number[]) => {})
let reel: Reel

beforeEach(() => {
  show.mockClear()
  cut.mockClear()
  onLit.mockClear()
  reel = createReel({ cut, show }, onLit)
  reel.start()
  cut.mockClear()
})

const shownStep = () => show.mock.lastCall?.[0].step
const isLit = () => onLit.mock.lastCall?.[0].length === 1

// a picture for every step's time, and for how many of them the input was lit
function play(pictures: number, speed: number, fromPicture = 0): number {
  let lit = 0

  for (let picture = fromPicture; picture < fromPicture + pictures; picture++) {
    reel.show(filmed, picture * STEP_MS, speed)
    lit += isLit() ? 1 : 0
  }

  return lit
}

// how many pictures it takes until it starts over
function picturesOfALoop(speed: number): number {
  let picture = 0

  while (cut.mock.calls.length === 0) {
    reel.show(filmed, picture * STEP_MS, speed)
    picture++
  }

  return picture - 1
}

test('at half the speed a loop takes twice as long', () => {
  const whole = picturesOfALoop(1)

  cut.mockClear()
  reel.goOn()
  cut.mockClear()

  expect(picturesOfALoop(0.5)).toBe(whole * 2)
})

test('at half the speed an input stays lit twice as long', () => {
  const lit = play(steps, 1)

  reel.goOn()

  expect(lit).toBeGreaterThan(0)
  expect(play(steps * 2, 0.5)).toBe(lit * 2)
})

test('another speed goes on from where it was', () => {
  play(21, 1)
  expect(shownStep()).toBe(19)

  play(2, 0.5, 21)
  expect(shownStep()).toBe(20)
  expect(cut).not.toHaveBeenCalled()
})

test('it starts over with its first picture, and stands on it while held', () => {
  play(picturesOfALoop(1), 1)
  reel.hold()
  play(5, 1, 500)
  expect(shownStep()).toBe(0)
  expect(isLit()).toBe(false)

  reel.goOn()
  play(3, 1, 900)
  expect(shownStep()).toBe(1)
})
