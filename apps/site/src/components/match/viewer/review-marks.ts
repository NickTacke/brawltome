import type { MatchInsights, Moment, StageHit } from '@brawltome/contracts'
import { positionAt } from '@brawltome/replay-core'
import type { OverlayFrame } from '@brawltome/replay-viewer'
import { slotColour } from '../match-styles'

type DrawOverlay = (ctx: CanvasRenderingContext2D, frame: OverlayFrame) => void
type StageBox = MatchInsights['insights']['stage']['box']

// the site's ink and strong text, as the canvas can't read the page's variables
const hitFill = 'hsl(224 19.5% 13.5% / 0.85)'
const hitText = 'hsl(207 26% 95%)'
// sizes in CSS pixels, turned into level units with the frame's scale
const ringRadiusPx = 34
const hitRadiusPx = 8
// from the feet to about the middle of a legend, in level units
const bodyMiddle = 80

function drawRing(ctx: CanvasRenderingContext2D, frame: OverlayFrame, slot: number, isVictim: boolean): void {
  const feet = positionAt(frame.match.timeline, slot, frame.step)

  if (!feet) {
    return
  }

  ctx.strokeStyle = slotColour(slot)
  ctx.lineWidth = (isVictim ? 2 : 1.5) / frame.scale
  ctx.globalAlpha = isVictim ? 1 : 0.8
  ctx.setLineDash(isVictim ? [] : [5 / frame.scale, 4 / frame.scale])
  ctx.beginPath()
  ctx.arc(feet.x, feet.y - bodyMiddle, ringRadiusPx / frame.scale, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.globalAlpha = 1
}

function drawHitNumber(
  ctx: CanvasRenderingContext2D,
  frame: OverlayFrame,
  at: { x: number; y: number },
  hit: StageHit,
  number: number,
) {
  const radius = hitRadiusPx / frame.scale

  ctx.fillStyle = hitFill
  ctx.strokeStyle = slotColour(hit.attacker)
  ctx.lineWidth = 1 / frame.scale
  ctx.beginPath()
  ctx.arc(at.x, at.y, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = hitText
  ctx.font = `700 ${11 / frame.scale}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(number), at.x, at.y)
}

function levelOf(box: StageBox, hit: StageHit): { x: number; y: number } {
  return { x: box.minX + hit.x * box.width, y: box.minY + hit.y * box.height }
}

// the stop's two players are ringed while it is headed for and stood on, the victim solid; once the replay stands on
// it, its hits are numbered where they landed
export function reviewMarksOf(
  insights: MatchInsights,
  stop: Moment | null,
  explained: Moment | null,
): DrawOverlay | undefined {
  if (!stop) {
    return undefined
  }

  const { box, marks } = insights.insights.stage
  const hits = explained ? marks.hits.filter((hit) => `punish-${hit.punishIndex}` === explained.key) : []

  return (ctx, frame) => {
    drawRing(ctx, frame, stop.victim, true)

    if (stop.attacker !== null && stop.attacker !== stop.victim) {
      drawRing(ctx, frame, stop.attacker, false)
    }

    hits.forEach((hit, index) => drawHitNumber(ctx, frame, levelOf(box, hit), hit, index + 1))
  }
}
