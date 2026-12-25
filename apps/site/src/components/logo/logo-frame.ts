import type { Point } from './flame-edges'
import { fireEdge, lightEdge, sparkEdge, tailEdge } from './flame-edges'
import type { Part } from './flames'
import { burn, crownPull, edgeParts, turnAround } from './flames'
import { ease, floatAt, mix, swellAt } from './rhythm'

// one moment of the logo: the outlines as svg paths, and how far the book and the sword are from their place
export type LogoFrame = {
  fire: string
  spark: string
  tail: string
  light: string
  bookY: number
  // the sword follows the book, so this is on top of the book's
  swordY: number
}

const wakeSec = 1.6
const flameAmount = 0.95

function pathOf(points: Point[]): string {
  return `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`
}

// a smooth line through a few points
function curveOf(points: Point[]): string {
  const at = (index: number) => points.at(index % points.length) ?? [0, 0]
  const [startX, startY] = at(0)

  const bends = points.map((from, index) => {
    const [before, to, after] = [at(index - 1), at(index + 1), at(index + 2)]

    return [
      from[0] + (to[0] - before[0]) / 6,
      from[1] + (to[1] - before[1]) / 6,
      to[0] - (after[0] - from[0]) / 6,
      to[1] - (after[1] - from[1]) / 6,
      ...to,
    ]
      .map((value) => value.toFixed(1))
      .join(' ')
  })

  return `M${startX.toFixed(1)} ${startY.toFixed(1)}C${bends.join('C')}Z`
}

type Moment = {
  timeSec: number
  amount: number
  bookY: number
  // where something is that follows the book this much later, and swings on by the overshoot
  follow: (lagSec: number, overshoot: number) => number
}

function momentAt(timeSec: number): Moment {
  // starts out as the still logo and wakes up from there
  const awake = ease(timeSec / wakeSec)
  const floatBefore = (lagSec: number) => awake * floatAt(timeSec - lagSec)
  const bookY = floatBefore(0)

  return {
    timeSec,
    amount: awake * flameAmount,
    bookY,
    follow: (lagSec, overshoot) => mix(bookY, floatBefore(lagSec), overshoot),
  }
}

function firePoint(point: Point, parts: Part[], { timeSec, amount, bookY, follow }: Moment): Point {
  const [x, y] = burn(point, parts, timeSec, amount)
  const drops = parts.map(({ flame, share, height }) => share * mix(bookY, follow(flame.lagSec, 1.2), height ** 1.4))

  return [x, y + drops.reduce((sum, drop) => sum + drop, 0)]
}

function sparkPoint([x, y]: Point, { timeSec, amount, follow }: Moment): Point {
  const angle = 0.15 * amount * Math.max(0, crownPull(timeSec - 0.5) - 0.1)
  const [turnedX, turnedY] = turnAround([x, y], [258, 52], angle)

  return [turnedX, turnedY - amount * 23 * crownPull(timeSec - 0.14) + follow(0.48, 1.2)]
}

// under the book the point hangs behind the float, and the swell that feeds the flames starts out as a low wave
function tailPoint([x, y]: Point, { timeSec, amount, bookY, follow }: Moment): Point {
  const depth = ease((y - 350) / 95)
  const side = ease((x - 200) / 113)
  const swell = mix(swellAt(timeSec, y, 0), swellAt(timeSec, y, 1), side)
  const out = amount * 9 * (swell - 0.45) * Math.sin(Math.PI * depth)
  const stretch = amount * 5 * (swellAt(timeSec, 445, 0.5) - 0.5) * depth ** 2

  return [x + (2 * side - 1) * 0.6 * out, y + mix(bookY, follow(0.42, 1.35), depth) + 0.8 * out + stretch]
}

// the light only gets longer and shorter, so it stays in the middle
function lightPoint([x, y]: Point, { timeSec, amount, bookY, follow }: Moment): Point {
  const stretch = amount * 3 * (swellAt(timeSec, 415, 0.5) - 0.5) * ease((y - 372) / 40)

  return [x, y + mix(bookY, follow(0.3, 1.2), ease((y - 365) / 48)) + stretch]
}

export function logoFrameAt(timeSec: number): LogoFrame {
  const moment = momentAt(timeSec)

  return {
    fire: pathOf(fireEdge.map((point, index) => firePoint(point, edgeParts[index] ?? [], moment))),
    spark: curveOf(sparkEdge.map((point) => sparkPoint(point, moment))),
    tail: pathOf(tailEdge.map((point) => tailPoint(point, moment))),
    light: pathOf(lightEdge.map((point) => lightPoint(point, moment))),
    bookY: moment.bookY,
    swordY: moment.follow(0.16, 1) - moment.bookY,
  }
}
