import type { Landing } from '../replay/landings'
import type { Press } from '../replay/presses'
import type { Swings } from '../replay/swings'
import type { FollowUpNode } from './follow-up-node'
import { childOf, emptyNode, sortChildren } from './follow-up-node'
import type { StringRun } from './string-run'
import { closeRun, extendRun, goesOnWith, isOnWayOut, isTryAt, openRun } from './string-run'

// a player's strings as a tree. a string starts with a press that lands on an enemy not being hit by them already, and
// each attack pressed after a landed one is a follow-up, until one misses or hits somebody else, the attacker is hit,
// the target is knocked out or the reset gap passes without a hit

type OpenString = { run: StringRun; path: FollowUpNode[] }

function close(swings: Swings, { run, path }: OpenString) {
  closeRun(swings, run)

  for (const node of path) {
    node.stringDamage += run.damage
    node.kos += run.kos.length
  }
}

function landOn(swings: Swings, open: OpenString | null, node: FollowUpNode, press: Press, landing: Landing) {
  const run = open?.run ?? openRun(swings, press, landing)
  const isTrue = open ? extendRun(swings, run, press, landing) : false
  const path = [...(open?.path ?? []), node]

  node.landed += 1
  node.trueLinks += isTrue ? 1 : 0
  node.runs.push(run)

  for (const passed of path) {
    passed.damageFrom += landing.damage
  }

  return { run, path }
}

function goesOn(swings: Swings, { run }: OpenString, press: Press, landing: Landing | undefined): boolean {
  return landing ? goesOnWith(swings, run, landing) : isTryAt(swings, run, press)
}

// in the order they landed, or were pressed when they missed: a thrown item can land long after the next attack
function pressesOf({ presses, landings }: Swings, slot: number): Press[] {
  const stepOf = (press: Press) => landings.get(press)?.step ?? press.step

  return presses.filter(({ player }) => player === slot).toSorted((left, right) => stepOf(left) - stepOf(right))
}

// what a player started their strings with, each with everything that followed it
export function readStarters(swings: Swings, slot: number): FollowUpNode[] {
  const root = emptyNode('', '')
  let open: OpenString | null = null

  for (const press of pressesOf(swings, slot)) {
    const landing = swings.landings.get(press)

    if (open && !goesOn(swings, open, press, landing)) {
      close(swings, open)
      open = null
    }

    // the target is on its way out: a swing after the killing hit is no follow-up
    if (open && !landing && isOnWayOut(swings, open.run)) {
      continue
    }

    const node = childOf(open?.path.at(-1) ?? root, press.weapon, press.code)

    node.tries += 1

    if (open && !landing) {
      close(swings, open)
    }

    open = landing ? landOn(swings, open, node, press, landing) : null
  }

  if (open) {
    close(swings, open)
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
