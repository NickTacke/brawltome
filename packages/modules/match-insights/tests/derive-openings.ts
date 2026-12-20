import type { RawEvent, RawLine } from './derive'
import { areEnemies, eventsOf } from './derive'
import { damageAt } from './derive-state'
import { isFromSwing } from './derive-swings'

// what a punish should hold, worked out from the hit and KO events alone

export type PunishSpan = { attacker: number; target: number; startStep: number; endStep: number }

export function hitsWithin(line: RawLine, span: PunishSpan): RawEvent[] {
  return eventsOf(line, 'hit').filter(
    (hit) =>
      hit.attacker === span.attacker &&
      hit.target === span.target &&
      hit.step >= span.startStep &&
      hit.step <= span.endStep,
  )
}

// a hit belongs to the swing its attacker started last when it came from that swing; anything thrown that hit on one
// step is one throw
function ownerOf(line: RawLine, hit: RawEvent): string {
  const index = line.timeline.events.indexOf(hit)

  const attack = line.timeline.events.findLast(
    (event, at) => at < index && event.type === 'attack' && event.player === hit.attacker,
  )

  if (attack && isFromSwing(hit, attack)) {
    return `attack@${line.timeline.events.indexOf(attack)}`
  }

  return `throw@${hit.step}@${hit.weapon}`
}

// a multi-hit move counts once
export function swingCount(line: RawLine, hits: RawEvent[]): number {
  return new Set(hits.map((hit) => ownerOf(line, hit))).size
}

export function damageBefore(line: RawLine, span: PunishSpan): number {
  return damageAt(line, span.target, span.startStep - 1)
}

// 1.5 s without a hit and the game is back in neutral: the gap that ends a punish, and the longest a KO can come
// after a punish's last hit and still be its KO
export const resetSteps = 90

export function lastHitStep(line: RawLine, span: PunishSpan): number {
  return Math.max(...hitsWithin(line, span).map((hit) => hit.step))
}

// within the reset gap after the punish's last hit, with no later punish of theirs on the target in between
export function endsInKo(line: RawLine, span: PunishSpan, spans: PunishSpan[]): boolean {
  const lastStep = lastHitStep(line, span)

  const ko = eventsOf(line, 'ko').find(
    (event) =>
      event.player === span.target &&
      event.killer === span.attacker &&
      event.step >= lastStep &&
      event.step - lastStep <= resetSteps,
  )

  if (!ko) {
    return false
  }

  const pairSpans = spans.filter((other) => other.attacker === span.attacker && other.target === span.target)

  return !pairSpans.some((other) => {
    const otherLast = lastHitStep(line, other)

    return otherLast > lastStep && otherLast <= ko.step
  })
}

export function isEnemyHit(line: RawLine, hit: RawEvent): boolean {
  return areEnemies(line, hit.attacker ?? 0, hit.target ?? 0)
}
