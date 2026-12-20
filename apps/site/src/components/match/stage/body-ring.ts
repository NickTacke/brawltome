import type { Stage, StageBox } from '@brawltome/contracts'
import { OFFSCREEN } from '@brawltome/replay-player'
import type { CSSProperties } from 'react'
import { tagHeightPx, tagLift } from './tag-stack'
import type { Legends } from './use-legends'
import { areLegendsDrawn } from './use-legends'

// every legend's standing hurtbox in the game is 145 by 160 level units on the feet; a move's own hurtbox isn't followed

// half the standing hurtbox's height, where the game centres its off-screen bubble
export const bodyMiddle: number = OFFSCREEN.bodyMiddle

// the standing hurtbox's diagonal, √(145² + 160²), so the ring cuts nothing of the body
export const bodyRingDiameter = 216

// a phone's fixed camera draws a legend a dozen px high; the ring must still show around a review hit's 16 px number
export const legendRingFloorPx = 32

// the 36 px portrait stands on the feet; widestShare caps the ring on a phone's small stage
const tokenRing = { middlePx: 14, diameterPx: 64, widestShare: 0.1 }
// up from the feet
const tokenTagTopPx = 72

export type DrawnBodies = { box: StageBox; areLegends: boolean }

export function drawnBodiesOf(stage: Stage, legends: Legends): DrawnBodies {
  return { box: stage.box, areLegends: areLegendsDrawn(legends) }
}

type Feet = { x: number; y: number }

// the mark layer covers the stage box, so level lengths are the same share of it at every zoom
function legendRingStyle(feet: Feet, box: StageBox, share: number): CSSProperties {
  const floorPx = legendRingFloorPx * share
  const widthShare = (bodyRingDiameter * share) / box.width

  return {
    left: `${feet.x * 100}%`,
    top: `${(feet.y - bodyMiddle / box.height) * 100}%`,
    width: `max(${floorPx}px, ${widthShare * 100}%)`,
    aspectRatio: '1',
  }
}

function tokenRingStyle(feet: Feet, share: number): CSSProperties {
  const widthPx = tokenRing.diameterPx * share
  const widestShare = tokenRing.widestShare * share

  return {
    left: `${feet.x * 100}%`,
    top: `calc(${feet.y * 100}% - ${tokenRing.middlePx}px)`,
    width: `min(${widthPx}px, ${widestShare * 100}%)`,
    aspectRatio: '1',
  }
}

// feet are in shares of the stage box; the element centres itself with its own translate
export function bodyRingStyle(feet: Feet, bodies: DrawnBodies, share = 1): CSSProperties {
  return bodies.areLegends ? legendRingStyle(feet, bodies.box, share) : tokenRingStyle(feet, share)
}

// pixels up from the feet
export type BodyPx = { ringMiddlePx: number; ringRadiusPx: number; tagTopPx: number }

// must match the sizes bodyRingStyle lays out

function legendRingDiameterPx(unitPx: number): number {
  return Math.max(bodyRingDiameter * unitPx, legendRingFloorPx)
}

function tokenRingDiameterPx(box: StageBox, unitPx: number): number {
  const markLayerWidthPx = box.width * unitPx

  return Math.min(tokenRing.diameterPx, markLayerWidthPx * tokenRing.widestShare)
}

export function bodyPxOf(bodies: DrawnBodies, unitPx: number): BodyPx {
  if (!bodies.areLegends) {
    return {
      ringMiddlePx: tokenRing.middlePx,
      ringRadiusPx: tokenRingDiameterPx(bodies.box, unitPx) / 2,
      tagTopPx: tokenTagTopPx,
    }
  }

  return {
    ringMiddlePx: bodyMiddle * unitPx,
    ringRadiusPx: legendRingDiameterPx(unitPx) / 2,
    tagTopPx: tagLift * unitPx + tagHeightPx,
  }
}
