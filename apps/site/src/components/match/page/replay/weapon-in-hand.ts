import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { valueAt } from '@brawltome/replay-core'

type LooseEvent = { step: number; type: string } & Record<string, unknown>

type Thrown = { player: unknown; step: number; weapon: string }

export type WeaponAt = (player: number, step: number, isThrow?: boolean) => string

function pressKey(player: unknown, step: number): string {
  return `${player}-${step}`
}

// the weapon each attack was made with. a weapon caught or lost on the very step of a press still shows in the hands
// as it was before, so the attack's own word goes first. a throw is named once it leaves the hand, which is also the
// only place an item such as a spike ball is
export function weaponReaderOf(timeline: ReplayTimelineInput): WeaponAt {
  const swungWith = new Map<string, string>()
  const thrown: Thrown[] = []
  const held = new Map(timeline.state.map(({ slot, weapon }) => [slot, weapon]))
  const events: LooseEvent[] = timeline.events ?? []

  for (const { step, type, player, weapon } of events) {
    if (typeof weapon !== 'string') {
      continue
    }

    if (type === 'attack') {
      swungWith.set(pressKey(player, step), weapon)
    } else if (type === 'throw') {
      thrown.push({ player, step, weapon })
    }
  }

  // a charged throw is let go of late, but always before the player's next attack
  const thrownAfter = (player: number, step: number) => {
    const isNext = (event: LooseEvent) => event.player === player && event.step > step && event.type === 'attack'
    const nextAttackStep = events.find(isNext)?.step ?? Number.POSITIVE_INFINITY

    return thrown.find((entry) => entry.player === player && entry.step >= step && entry.step < nextAttackStep)?.weapon
  }

  return (player, step, isThrow = false) => {
    const own = isThrow ? thrownAfter(player, step) : swungWith.get(pressKey(player, step))

    return own ?? valueAt(held.get(player), step) ?? 'Unarmed'
  }
}
