// the points of a timed match as they come in. a replay only has what everyone ended with, so they are counted by the
// game's rules since patch 9.08: https://brawlhalla.wiki.gg/wiki/Timed

import type { Match } from '@brawltome/match-drawing'
import { isByAnother } from '@brawltome/match-drawing'
import type { ReplayEvent } from '@brawltome/replay-core'
import { valueAt } from '@brawltome/replay-core'

const POINTS = { ko: 5, leaderFall: 5, sidekick: 1, bombPass: 1 }
const damagePerPoint = 10

type Series = Array<[number, number]>

type Gain = { step: number; slot: number; points: number }

function isHitBy({ type, attacker, target, teamDamage }: ReplayEvent, slot: number): boolean {
  return type === 'hit' && attacker === slot && target !== slot && !teamDamage
}

// the damage of an attack counts together, rounded, once the player is no longer in it
function attackGains({ source, timeline }: Match, slot: number, hits: ReplayEvent[]): Gain[] {
  const moves = timeline.state[String(slot)]?.move ?? []
  const rests = moves.filter(([, move]) => move === '').map(([step]) => step)
  const isAttacking = (step: number) => (valueAt(moves, step) ?? '') !== ''
  const damages = new Map<number, number>()

  for (const { step, damage = 0 } of hits) {
    const endStep = isAttacking(step) ? (rests.find((rest) => rest > step) ?? source.endStep) : step

    damages.set(endStep, (damages.get(endStep) ?? 0) + damage)
  }

  return [...damages].map(([step, damage]) => ({ step, slot, points: Math.round(damage / damagePerPoint) }))
}

// what a player earns by what they do themselves
function ownGains(match: Match, slot: number): Gain[] {
  const { events = [], casts } = match.source
  const hits = events.filter((event) => isHitBy(event, slot))
  const kos = events.filter((event) => isByAnother(event) && event.killer === slot && !event.teamKo)
  const passes = hits.filter(({ move }) => move === 'StickyBombPassPower')
  const sidekicks = casts?.filter(({ player, move }) => player === slot && move === 'SpawnBotHorn') ?? []

  return [
    ...attackGains(match, slot, hits),
    ...kos.map(({ step }) => ({ step, slot, points: POINTS.ko })),
    ...passes.map(({ step }) => ({ step, slot, points: POINTS.bombPass })),
    ...sidekicks.map(({ step }) => ({ step, slot, points: POINTS.sidekick })),
  ]
}

function sidesOf({ teams, slots }: Match): number[][] {
  return teams.length > 1 ? teams : slots.map((slot) => [slot])
}

type Totals = Map<number, number>

const sumOf = (totals: Totals, slots: number[]) => slots.reduce((sum, slot) => sum + (totals.get(slot) ?? 0), 0)

// when somebody of the side in front falls out alone, everyone else shares five points, rounded up
function gainersOf(match: Match, totals: Totals, fallen: number): number[] {
  const sides = sidesOf(match)
  const own = sides.find((side) => side.includes(fallen)) ?? []
  const isInFront = sides.every((side) => side === own || sumOf(totals, side) < sumOf(totals, own))

  return isInFront ? match.slots.filter((slot) => !own.includes(slot)) : []
}

function countsOf(match: Match): Map<number, Series> {
  const totals: Totals = new Map()
  const counts = new Map(match.slots.map((slot): [number, Series] => [slot, []]))

  const add = ({ step, slot, points }: Gain) => {
    const total = (totals.get(slot) ?? 0) + points

    totals.set(slot, total)
    counts.get(slot)?.push([step, total])
  }

  const falls = (match.source.events ?? []).filter((event) => event.type === 'ko' && !isByAnother(event))
  const fallPoints = Math.ceil(POINTS.leaderFall / Math.max(match.slots.length - 1, 1))

  const happenings = [...match.slots.flatMap((slot) => ownGains(match, slot)), ...falls].sort(
    (left, right) => left.step - right.step,
  )

  for (const happening of happenings) {
    if ('points' in happening) {
      add(happening)
    } else if (happening.player !== undefined) {
      const { step, player } = happening

      gainersOf(match, totals, player).forEach((slot) => add({ step, slot, points: fallPoints }))
    }
  }

  return counts
}

const keptCounts = new WeakMap<Match, Map<number, Series>>()

function countOf(match: Match, slot: number): Series {
  const counts = keptCounts.get(match) ?? countsOf(match)

  keptCounts.set(match, counts)

  return counts.get(slot) ?? []
}

// counted a few points off what the game says is how near the rules come. further off, the match went by the older
// rules, which take points away and give no more than two
function isByTheseRules(counted: number, final: number): boolean {
  return final >= 0 && Math.abs(counted - final) <= 3 + final / 10
}

// pointsAt is a player's points at a step, and at the last one what the game ended with. none in a match without points,
// nor before its end in one that went by other rules
export function pointsAt(match: Match, slot: number, step: number): number | undefined {
  const final = match.scores.get(slot)

  if (final === undefined || step >= match.timeline.endStep) {
    return final
  }

  const count = countOf(match, slot)
  const counted = count.at(-1)?.[1] ?? 0

  if (!isByTheseRules(counted, final)) {
    return undefined
  }

  // stretched to end on the game's number, so nobody stands ahead until the last step only for being counted better
  return counted === 0 ? 0 : Math.round(((valueAt(count, step) ?? 0) * final) / counted)
}
