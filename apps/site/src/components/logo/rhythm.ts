export function mix(from: number, to: number, share: number): number {
  return from + (to - from) * share
}

export function ease(value: number): number {
  const t = Math.min(1, Math.max(0, value))

  return t * t * (3 - 2 * t)
}

function randomOf(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43_758.5453

  return value - Math.floor(value)
}

// wanders smoothly between -1 and 1 and never repeats, one turn for every 1 of time
function drift(time: number, seed: number): number {
  const turn = Math.floor(time)
  const from = randomOf(turn + seed * 57)
  const to = randomOf(turn + 1 + seed * 57)

  return mix(from, to, ease(time - turn)) * 2 - 1
}

const floatHeight = 3.2

// how far the book is from its place, down is positive. no two floats are equally high or take equally long
export function floatAt(timeSec: number): number {
  const phase = timeSec * 1.42 + 0.42 * Math.sin(timeSec * 0.31 + 1)
  const height = floatHeight * (0.86 + 0.14 * Math.sin(timeSec * 0.23))

  return height * Math.sin(phase)
}

const lowestPoint = 445
const climbPerSec = 230

function passedAt(timeSec: number, y: number): number {
  return timeSec - (lowestPoint - y) / climbPerSec
}

// what feeds the flames: it starts at the lowest point and runs up a side, 0 at rest and about 1 while it passes.
// side 0 is the left and 1 the right, which is a little ahead
export function swellAt(timeSec: number, y: number, side: number): number {
  const passed = passedAt(timeSec, y)
  const wave = Math.sin(passed * 2.3 + 0.8 * Math.sin(passed * 0.41 + side * 2) + side * 1.3)

  return ease(0.5 + 0.6 * wave) * (0.82 + 0.18 * drift(passed / 2.3, 50))
}

export type Beat = { turnSec: number; seed: number; side: number }

function ownBeatAt(timeSec: number, { turnSec, seed }: Beat): number {
  const slow = drift(timeSec / turnSec, seed)
  const quick = drift(timeSec / turnSec / 0.6, seed + 40)

  return ease(0.5 + 0.75 * (0.75 * slow + 0.25 * quick))
}

// half of what a flame does comes with the swell and half is its own, so no two flames move alike
export function strengthAt(timeSec: number, y: number, beat: Beat): number {
  return 0.55 * ownBeatAt(passedAt(timeSec, y) + 0.8, beat) + 0.55 * swellAt(timeSec, y, beat.side)
}
