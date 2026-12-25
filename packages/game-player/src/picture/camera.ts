// keeps both players in the picture, with room about them. one who was knocked out isn't followed until they respawn
import type { Rect } from '@brawltome/replay-core'
import { positionAt, valueAt } from '@brawltome/replay-core'
import type { Moment } from './between-steps'

export type Room = {
  leastWidth: number
  around: number
  // a try is over with a knockout, so there the picture stays where it happened
  staysAfterKnockout?: boolean
}

const shape = 16 / 9
// how fast the view goes where it is headed
const easeMs = 170
// where the players stand in the picture, from its top
const playersAt = 0.62
const outStatuses = new Set(['ko', 'eliminated'])

const spanOf = (values: number[]) => Math.max(...values) - Math.min(...values)
const middleOf = (values: number[]) => (Math.max(...values) + Math.min(...values)) / 2
const clamp = (value: number, least: number, most: number) => Math.min(Math.max(value, least), Math.max(least, most))

const isOut = ({ match, step }: Moment, slot: number) =>
  outStatuses.has(valueAt(match.timeline.state[String(slot)]?.status, step) ?? '')

export function viewOf(moment: Moment, { leastWidth, around }: Room): Rect {
  const { match, step } = moment
  const { bounds, timeline, slots } = match
  const inPlay = slots.filter((slot) => !isOut(moment, slot))
  const places = inPlay.flatMap((slot) => positionAt(timeline, slot, step) ?? [])

  if (places.length === 0) {
    return bounds
  }

  const xs = places.map(({ x }) => x)
  const ys = places.map(({ y }) => y)
  const wanted = Math.max(leastWidth, spanOf(xs) + around, (spanOf(ys) + around / shape) * shape)
  const width = Math.min(wanted, bounds.width)
  const height = width / shape

  return {
    x: clamp(middleOf(xs) - width / 2, bounds.x, bounds.x + bounds.width - width),
    y: clamp(middleOf(ys) - height * playersAt, bounds.y, bounds.y + bounds.height - height),
    width,
    height,
  }
}

export function createCamera(room: Room) {
  let view: Rect | undefined
  let movedAt = 0

  return {
    // the view at a time, whatever the screen's rate
    at: (moment: Moment, nowMs: number): Rect => {
      if (view && room.staysAfterKnockout && moment.match.slots.some((slot) => isOut(moment, slot))) {
        return view
      }

      const target = viewOf(moment, room)
      const from = view ?? target
      const share = 1 - Math.exp(-Math.min(nowMs - movedAt, 100) / easeMs)

      movedAt = nowMs

      view = {
        x: from.x + (target.x - from.x) * share,
        y: from.y + (target.y - from.y) * share,
        width: from.width + (target.width - from.width) * share,
        height: from.height + (target.height - from.height) * share,
      }

      return view
    },
    // the next view is a cut
    cut: () => {
      view = undefined
    },
  }
}
