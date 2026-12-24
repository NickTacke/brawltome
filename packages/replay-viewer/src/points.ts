// the points of a timed match as they come in. a replay only has what everyone ended with, so they are counted by the
// game's own rules: https://brawlhalla.wiki.gg/wiki/Timed

import type { Match } from '@brawltome/match-drawing'
import { isByAnother } from '@brawltome/match-drawing'
import type { ReplayEvent } from '@brawltome/replay-core'
import { valueAt } from '@brawltome/replay-core'

const POINTS = { ko: 5, sidekick: 1, bombPass: 1 }
const damagePerPoint = 10

// counted this far from what the game says, the match went by other rules, such as the older two points for a KO
const mostOff = 3

type Series = Array<[number, number]>

type Gain = { step: number; points: number }

function isHitBy({ type, attacker, target, teamDamage }: ReplayEvent, slot: number): boolean {
  return type === 'hit' && attacker === slot && target !== slot && !teamDamage
}

// the damage of an attack counts together, rounded, once the player is no longer in it
function attackGains({ source, timeline }: Match, slot: number, hits: ReplayEvent[]): Gain[] {
  const rests = (timeline.state[String(slot)]?.move ?? []).filter(([, move]) => move === '').map(([step]) => step)
  const isAttacking = (step: number) => (valueAt(timeline.state[String(slot)]?.move, step) ?? '') !== ''
  const damages = new Map<number, number>()

  for (const { step, damage = 0 } of hits) {
    const endStep = isAttacking(step) ? (rests.find((rest) => rest > step) ?? source.endStep) : step

    damages.set(endStep, (damages.get(endStep) ?? 0) + damage)
  }

  return [...damages].map(([step, damage]) => ({ step, points: Math.round(damage / damagePerPoint) }))
}

function gainsOf(match: Match, slot: number): Gain[] {
  const { events = [], casts } = match.source
  const hits = events.filter((event) => isHitBy(event, slot))
  const kos = events.filter((event) => isByAnother(event) && event.killer === slot)
  const passes = hits.filter(({ move }) => move === 'StickyBombPassPower')
  const sidekicks = casts?.filter(({ player, move }) => player === slot && move === 'SpawnBotHorn') ?? []

  return [
    ...attackGains(match, slot, hits),
    ...kos.map(({ step }) => ({ step, points: POINTS.ko })),
    ...passes.map(({ step }) => ({ step, points: POINTS.bombPass })),
    ...sidekicks.map(({ step }) => ({ step, points: POINTS.sidekick })),
  ].sort((left, right) => left.step - right.step)
}

function countOf(match: Match, slot: number): Series {
  let total = 0

  return gainsOf(match, slot).map(({ step, points }) => {
    total += points

    return [step, total]
  })
}

const counts = new WeakMap<Match, Map<number, Series>>()

function keptCountOf(match: Match, slot: number): Series {
  const kept = counts.get(match) ?? new Map<number, Series>()
  const count = kept.get(slot) ?? countOf(match, slot)

  counts.set(match, kept.set(slot, count))

  return count
}

// pointsAt is a player's points at a step, and at the last one what the game ended with. none in a match without points,
// nor before its end in one that went by other rules
export function pointsAt(match: Match, slot: number, step: number): number | undefined {
  const final = match.scores.get(slot)

  if (final === undefined || step >= match.timeline.endStep) {
    return final
  }

  const count = keptCountOf(match, slot)
  const counted = count.at(-1)?.[1] ?? 0

  return Math.abs(counted - final) > mostOff ? undefined : Math.min(valueAt(count, step) ?? 0, final)
}
