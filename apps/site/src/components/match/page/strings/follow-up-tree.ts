import { timeAt } from '@brawltome/replay-core'
import type { Landing } from '../replay/landings'
import type { Press } from '../replay/presses'
import type { Swings } from '../replay/swings'
import type { FollowUpNode } from './follow-up-node'
import { childOf, emptyNode, sortChildren } from './follow-up-node'
import { koStepAfter } from './knockouts'
import { isStunnedAt, trueLinkSteps } from './stun'

// a player's strings as a tree. a string starts with a press that lands on an enemy not being hit by them already,
// and each attack pressed after a landed one is a follow-up, until one misses, the attacker is hit, the target is
// knocked out or the reset gap passes without a press

// 1.5 s without a hit and the game is back in neutral; the same gap the match insights end a punish on
export const resetSteps = 90

type OpenString = { path: FollowUpNode[]; lastHitStep: number; target: number; startMs: number; damage: number }

function wasHitBetween({ enemyHits }: Swings, player: number, afterStep: number, untilStep: number): boolean {
  return enemyHits.some((hit) => hit.target === player && hit.step > afterStep && hit.step <= untilStep)
}

function wasKnockedOut({ timeline }: Swings, { target, lastHitStep }: OpenString): boolean {
  return koStepAfter(timeline, target, lastHitStep) <= lastHitStep + resetSteps
}

function isTrueLink({ timeline }: Swings, open: OpenString, { target, step }: Landing): boolean {
  const stepBefore = step - 1

  return (
    target === open.target &&
    (isStunnedAt(timeline, target, stepBefore) || isStunnedAt(timeline, target, stepBefore - trueLinkSteps))
  )
}

function closeString(open: OpenString, isKo: boolean) {
  for (const node of open.path) {
    node.stringDamage += open.damage
    node.kos += isKo ? 1 : 0
  }
}

function landOn(swings: Swings, open: OpenString | null, node: FollowUpNode, landing: Landing): OpenString {
  const path = open ? [...open.path, node] : [node]
  const startMs = open?.startMs ?? timeAt(swings.timeline, landing.step)

  node.landed += 1
  node.startsMs.push(startMs)

  if (open && isTrueLink(swings, open, landing)) {
    node.trueLinks += 1
  }

  for (const passed of path) {
    passed.damageFrom += landing.damage
  }

  return {
    path,
    lastHitStep: landing.lastStep,
    target: landing.target,
    startMs,
    damage: (open?.damage ?? 0) + landing.damage,
  }
}

function goesOn(swings: Swings, open: OpenString, press: Press): boolean {
  const isInTime = press.step - open.lastHitStep <= resetSteps

  return isInTime && !wasHitBetween(swings, press.player, open.lastHitStep, press.step)
}

// what a player started their strings with, each with everything that followed it
export function readStarters(swings: Swings, slot: number): FollowUpNode[] {
  const root = emptyNode('', '')
  let open: OpenString | null = null

  for (const press of swings.presses.filter((entry) => entry.player === slot)) {
    const landing = swings.landings.get(press)

    if (open && !goesOn(swings, open, press)) {
      closeString(open, wasKnockedOut(swings, open))
      open = null
    }

    // the target is on its way out: a swing after the killing hit is no follow-up
    if (open && !landing && wasKnockedOut(swings, open)) {
      continue
    }

    const node = childOf(open?.path.at(-1) ?? root, swings.weaponAt(slot, press.step), press.code)

    node.tries += 1

    if (open && !landing) {
      closeString(open, false)
    }

    open = landing ? landOn(swings, open, node, landing) : null
  }

  if (open) {
    closeString(open, wasKnockedOut(swings, open))
  }

  sortChildren(root)

  return root.children
}

// the starters that landed at least once, the one that landed most first
export function landedStartersOf(starters: FollowUpNode[]): FollowUpNode[] {
  return starters
    .filter((starter) => starter.landed > 0)
    .toSorted((left, right) => right.landed - left.landed || right.stringDamage - left.stringDamage)
}
