import type { BodyPx } from '../stage/body-ring'
import type { Pose } from '../stage/pose'
import { tagWidthPx } from '../stage/tag-stack'

// every measure here is in stage pixels

type Size = { width: number; height: number }
export type Rect = { left: number; top: number; right: number; bottom: number }
export type Point = { x: number; y: number }

export type CardSpace = {
  card: Size
  stage: Size
  body: BodyPx
  panel: { edge: 'top' | 'bottom'; bandPx: number }
  obstacles: Rect[]
}

export type StopPlayers = { victim: number | null; attacker: number | null }

export type CardPlace = Point & {
  // no place for a card of this shape stays clear of the stop's players
  isOnStopPlayers: boolean
}

// the same gap to the stage's edges as the lanes panel keeps
const gapPx = 8
const ringAirPx = 4
// shares of the stage width tried in each row, in order: the corners, the middle, then between
const acrossShares = [0, 1, 0.5, 0.25, 0.75, 0.125, 0.875, 0.375, 0.625]

function ringMiddle(pose: Pose, { stage, body }: CardSpace): Point {
  return { x: pose.x * stage.width, y: pose.y * stage.height - body.ringMiddlePx }
}

function bodyRect(pose: Pose, space: CardSpace): Rect {
  const middle = ringMiddle(pose, space)
  const ringReach = space.body.ringRadiusPx + ringAirPx
  const halfWidth = Math.max(ringReach, tagWidthPx / 2)
  const tagTop = pose.y * space.stage.height - space.body.tagTopPx

  return {
    left: middle.x - halfWidth,
    top: Math.min(middle.y - ringReach, tagTop),
    right: middle.x + halfWidth,
    bottom: middle.y + ringReach,
  }
}

function sharedArea(left: Rect, right: Rect): number {
  const width = Math.min(left.right, right.right) - Math.max(left.left, right.left)
  const height = Math.min(left.bottom, right.bottom) - Math.max(left.top, right.top)

  return width > 0 && height > 0 ? width * height : 0
}

function rectAt(place: Point, card: Size): Rect {
  return { left: place.x, top: place.y, right: place.x + card.width, bottom: place.y + card.height }
}

function rowBounds({ card, stage, panel }: CardSpace): { top: number; bottom: number } {
  const top = gapPx + (panel.edge === 'top' ? panel.bandPx : 0)
  const bottom = stage.height - gapPx - card.height - (panel.edge === 'bottom' ? panel.bandPx : 0)

  return { top, bottom }
}

// in order of preference: the top first, as it is sky on every stage, and corners before the places between
function placesIn(space: CardSpace): Point[] {
  const { card, stage, obstacles } = space
  const { top, bottom } = rowBounds(space)
  const reach = Math.max(stage.width - 2 * gapPx - card.width, 0)
  // for when something lying along the top takes the top row
  const alongTop = obstacles.filter((obstacle) => obstacle.top === 0)
  const underObstacles = Math.max(top, ...alongTop.map((obstacle) => obstacle.bottom + gapPx))
  // a card too tall for the room between the stage's edge and the band gets no row
  const rows = [top, underObstacles, bottom, (top + bottom) / 2].filter((y) => y >= top && y <= bottom)
  const places = rows.flatMap((y) => acrossShares.map((share) => ({ x: gapPx + reach * share, y })))
  const isFree = (place: Point) => obstacles.every((obstacle) => sharedArea(rectAt(place, card), obstacle) === 0)

  return places.filter(isFree)
}

// for a stage too small to hold the card beside the lanes
function cornerInside({ card, stage }: CardSpace): Point {
  return {
    x: Math.max(Math.min(gapPx, stage.width - card.width), 0),
    y: Math.max(Math.min(gapPx, stage.height - card.height), 0),
  }
}

// when no place stays clear of the stop's players it says so, and the page then tries the low, wide card
export function placeCard(poses: Pose[], space: CardSpace, stop: StopPlayers): CardPlace {
  const shown = poses.filter((pose) => pose.isInPlay)
  const ofStop = shown.filter((pose) => pose.slot === stop.victim || pose.slot === stop.attacker)

  const coverOf = (place: Point, players: Pose[]) =>
    players.reduce((sum, pose) => sum + sharedArea(rectAt(place, space.card), bodyRect(pose, space)), 0)

  const places = placesIn(space)
  const clear = places.filter((place) => coverOf(place, ofStop) === 0)
  const best = clear.sort((left, right) => coverOf(left, shown) - coverOf(right, shown))[0]

  if (best) {
    return { ...best, isOnStopPlayers: false }
  }

  const leastOnStop = places.sort((left, right) => coverOf(left, ofStop) - coverOf(right, ofStop))[0]

  return { ...(leastOnStop ?? cornerInside(space)), isOnStopPlayers: true }
}

// null when the card already reaches the ring
export function lineToRing(place: Point, space: CardSpace, pose: Pose): { from: Point; to: Point } | null {
  const card = rectAt(place, space.card)
  const ring = ringMiddle(pose, space)
  const radiusPx = space.body.ringRadiusPx

  const from = {
    x: ring.x > (card.left + card.right) / 2 ? card.right : card.left,
    y: ring.y > (card.top + card.bottom) / 2 ? card.bottom : card.top,
  }

  const length = Math.hypot(from.x - ring.x, from.y - ring.y)

  if (length <= radiusPx) {
    return null
  }

  const reach = radiusPx / length

  return { from, to: { x: ring.x + (from.x - ring.x) * reach, y: ring.y + (from.y - ring.y) * reach } }
}
