import type { ReplayTimelineInput } from '@brawltome/replay-core'
import type { Point } from './point'

// one time a move connected
export type TimelineHit = {
  step: number
  attacker: number
  target: number
  // the game's own name for it
  move: string
  weapon: string
  damage: number
  isOnTeammate: boolean
  at: Point
}

// the timeline's type promises no more of an event than a step and a type
export type LooseEvent = { step: number; type: string } & Record<string, unknown>

function numberOf(value: unknown): number {
  return typeof value === 'number' ? value : 0
}

// a hit that lacks its players or move is left out
function readHit(event: LooseEvent): TimelineHit[] {
  const { step, type, attacker, target, move, weapon } = event
  const isBetweenPlayers = typeof attacker === 'number' && typeof target === 'number'

  if (type !== 'hit' || !isBetweenPlayers || typeof move !== 'string' || typeof weapon !== 'string') {
    return []
  }

  const at = { x: numberOf(event.x), y: numberOf(event.y) }
  const isOnTeammate = event.teamDamage === true

  return [{ step, attacker, target, move, weapon, damage: numberOf(event.damage), isOnTeammate, at }]
}

export function hitsOf(timeline: ReplayTimelineInput): TimelineHit[] {
  return (timeline.events ?? []).flatMap(readHit)
}
