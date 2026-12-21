import type { ReplayLaunch } from '@brawltome/replay-core'
import { launchDirection, positionAt } from '@brawltome/replay-core'
import type { OverlayFrame } from '@brawltome/replay-viewer'
import { formatDamage } from '../../match-format'
import { timeOfStep } from '../../viewer/use-viewer-review'
import { actorColour } from './actor-colour'
import { drawText, drawTrail, sizeOf, strong } from './draw-tools'
import type { KoExit } from './ko-exits'
import type { LiveHit, MatchReplay } from './match-replay'
import type { Point } from './point'

// what the page draws over the match as it plays: the move by who landed it, its damage where it hit, the way it
// sends them, and a KO's way out

const moveShownMs = 800
const arrowShownMs = 420
// the first hits of a move that hits many times hardly move anyone
const leastStrength = 10
// a KO's way out stays this long once it has happened
const exitHeldMs = 1500
// from the feet to about the middle of a legend, in level units
const bodyMiddle = 85

type Drawing = { ctx: CanvasRenderingContext2D; frame: OverlayFrame; replay: MatchReplay; nowMs: number }

function fadeOf(progress: number): number {
  return Math.min(1, (1 - progress) * 3)
}

function textSizeOf(frame: OverlayFrame): number {
  return Math.max(sizeOf(frame), 0.55)
}

function drawMoveName({ ctx, frame, nowMs }: Drawing, hit: LiveHit): void {
  const attacker = positionAt(frame.match.timeline, hit.attacker, frame.step)

  if (!attacker) {
    return
  }

  const size = textSizeOf(frame)

  ctx.globalAlpha = fadeOf((nowMs - hit.timeMs) / moveShownMs)

  drawText(ctx, frame.scale, {
    text: hit.code,
    at: { x: attacker.x, y: attacker.y + (24 * size) / frame.scale },
    px: 22 * size,
    colour: actorColour(hit.attacker),
    weight: 700,
  })

  ctx.globalAlpha = 1
}

function drawDamage({ ctx, frame, nowMs }: Drawing, hit: LiveHit): void {
  const { scale } = frame
  const progress = (nowMs - hit.timeMs) / moveShownMs
  const size = textSizeOf(frame)
  const risen = (24 * (1 - (1 - progress) ** 3) * size) / scale

  ctx.globalAlpha = fadeOf(progress)

  drawText(ctx, scale, {
    text: formatDamage(hit.damage),
    at: { x: hit.at.x, y: hit.at.y - (54 * size) / scale - risen },
    px: (24 + Math.min(hit.damage, 40) * 0.5) * size,
    colour: strong,
  })

  ctx.globalAlpha = 1
}

function drawHits(drawing: Drawing): void {
  const { replay, nowMs } = drawing
  const fresh = replay.hits.filter(({ timeMs }) => timeMs <= nowMs && nowMs - timeMs <= moveShownMs)

  for (const hit of fresh) {
    drawDamage(drawing, hit)
  }

  // in a fast string one name takes the other's place
  const latestByAttacker = new Map(fresh.map((hit) => [hit.attacker, hit]))

  for (const hit of latestByAttacker.values()) {
    drawMoveName(drawing, hit)
  }
}

function drawArrow(ctx: CanvasRenderingContext2D, scale: number, from: Point, to: Point, colour: string): void {
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  const head = 16 / scale
  const wing = (side: number) => ({ x: to.x - head * Math.cos(angle + side), y: to.y - head * Math.sin(angle + side) })
  const [left, right] = [wing(0.5), wing(-0.5)]

  ctx.fillStyle = colour
  ctx.beginPath()
  ctx.moveTo(to.x, to.y)
  ctx.lineTo(left.x, left.y)
  ctx.lineTo(right.x, right.y)
  ctx.closePath()
  ctx.fill()
}

// the arrow starts where they were hit and grows with how hard the hit was
function drawLaunch({ ctx, frame, replay, nowMs }: Drawing, launch: ReplayLaunch): void {
  const progress = (nowMs - timeOfStep(replay.source, launch.step)) / arrowShownMs
  const feet = positionAt(frame.match.timeline, launch.victim, launch.step)

  if (progress < 0 || progress > 1 || !feet || launch.attacker === 0 || launch.strength < leastStrength) {
    return
  }

  const { scale } = frame
  const heading = launchDirection(launch.angle)
  const length = Math.min(110 + launch.strength * 2.2, 420) * (1 - (1 - progress) ** 3)
  const from = { x: feet.x, y: feet.y - bodyMiddle }
  const to = { x: from.x + heading.x * length, y: from.y + heading.y * length }
  const colour = actorColour(launch.attacker)

  const opacity = fadeOf(progress) * 0.9

  drawTrail(ctx, scale, [from, to], { colour, widthPx: 7, opacity })
  ctx.globalAlpha = opacity
  drawArrow(ctx, scale, from, to, colour)
  ctx.globalAlpha = 1
}

// a move that hits many times sends its target off again and again, and only the last way they went is drawn
function latestLaunches({ source }: MatchReplay, step: number): ReplayLaunch[] {
  const byVictim = new Map<number, ReplayLaunch>()

  for (const launch of source.launches ?? []) {
    if (launch.step <= step) {
      byVictim.set(launch.victim, launch)
    }
  }

  return [...byVictim.values()]
}

function drawExit({ ctx, frame, nowMs }: Drawing, { ko, path, samples }: KoExit): void {
  if (nowMs < ko.flightFromMs || nowMs > ko.timeMs + exitHeldMs) {
    return
  }

  const isOut = nowMs >= ko.timeMs
  const flown = isOut ? path : samples.filter((sample) => sample.step <= frame.step)

  drawTrail(ctx, frame.scale, flown, {
    colour: actorColour(ko.killer),
    widthPx: 14 * sizeOf(frame),
    opacity: isOut ? fadeOf((nowMs - ko.timeMs) / exitHeldMs) * 0.85 : 0.85,
  })
}

export function drawLive(ctx: CanvasRenderingContext2D, frame: OverlayFrame, replay: MatchReplay): void {
  const drawing = { ctx, frame, replay, nowMs: timeOfStep(replay.source, frame.step) }

  for (const exit of replay.exits) {
    drawExit(drawing, exit)
  }

  for (const launch of latestLaunches(replay, frame.step)) {
    drawLaunch(drawing, launch)
  }

  drawHits(drawing)
}
