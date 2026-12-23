// what the game draws over what: the players and the objects in one order. no Node APIs
import { slotsOf } from './state.ts'
import { valueAt } from './steps.ts'
import type { ObjectPose, Timeline } from './timeline.ts'

export type DrawnItem = { slot: number; object?: undefined } | { slot?: undefined; object: ObjectPose }

// the players and the objects of a step in the order to draw them. the game puts most effects right over or right
// under one player, so they can lie between two. a replay parsed before that was recorded only says which objects lie
// under the first player, and those are drawn under all of them
export function drawOrderAt(timeline: Pick<Timeline, 'state'>, step: number, objects: ObjectPose[]): DrawnItem[] {
  const players = slotsOf(timeline).map((slot) => {
    return { item: { slot }, order: valueAt(timeline.state[String(slot)]?.order, step) ?? 0 }
  })

  const drawn = objects.map((object) => {
    return { item: { object }, order: object.order ?? (object.behind ? -1 : Number.MAX_SAFE_INTEGER) }
  })

  return [...players, ...drawn].sort((one, other) => one.order - other.order).map(({ item }) => item)
}
