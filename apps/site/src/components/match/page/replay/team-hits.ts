import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { timeOfStep } from '../../viewer/use-viewer-review'
import { hitCode, stringPartOf } from './cast-code'
import type { Point } from './point'
import { hitsOf } from './timeline-hits'

// one move that hit a teammate, with everything it did to them
export type TeamHit = {
  timeMs: number
  lastMs: number
  attacker: number
  target: number
  code: string
  // which hit of a greatsword string it was
  part: string
  weapon: string
  damage: number
  // where it first hit, in level units
  at: Point
}

// the hits of one move follow each other within this
const sameMoveMs = 700

function isSameMove(last: TeamHit | undefined, hit: TeamHit): last is TeamHit {
  return (
    last !== undefined &&
    last.attacker === hit.attacker &&
    last.target === hit.target &&
    last.code === hit.code &&
    last.part === hit.part &&
    last.weapon === hit.weapon &&
    hit.timeMs - last.lastMs <= sameMoveMs
  )
}

// the insights leave team hits out of every opening, so they are read from the replay
export function readTeamHits(source: ReplayTimelineInput): TeamHit[] {
  const moves: TeamHit[] = []

  for (const event of hitsOf(source).filter((hit) => hit.isOnTeammate)) {
    const { attacker, target, weapon, damage, at } = event
    const timeMs = timeOfStep(source, event.step)
    const code = hitCode(event.move, weapon)
    const part = stringPartOf(event.move)
    const hit = { timeMs, lastMs: timeMs, attacker, target, code, part, weapon, damage, at }
    const last = moves.at(-1)

    if (isSameMove(last, hit)) {
      moves[moves.length - 1] = { ...last, lastMs: timeMs, damage: last.damage + damage }
    } else {
      moves.push(hit)
    }
  }

  return moves
}
