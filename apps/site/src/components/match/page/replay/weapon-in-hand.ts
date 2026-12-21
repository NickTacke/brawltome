import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { valueAt } from '@brawltome/replay-core'

type LooseEvent = { step: number; type: string } & Record<string, unknown>

function pressKey(player: unknown, step: number): string {
  return `${player}-${step}`
}

// the weapon each attack was made with. a weapon caught or lost on the very step of a press still shows in the hands
// as it was before, so the attack's own word goes first
export function weaponReaderOf(timeline: ReplayTimelineInput): (player: number, step: number) => string {
  const swungWith = new Map<string, string>()
  const held = new Map(timeline.state.map(({ slot, weapon }) => [slot, weapon]))
  const events: LooseEvent[] = timeline.events ?? []

  for (const { step, type, player, weapon } of events) {
    if (type === 'attack' && typeof weapon === 'string') {
      swungWith.set(pressKey(player, step), weapon)
    }
  }

  return (player, step) => swungWith.get(pressKey(player, step)) ?? valueAt(held.get(player), step) ?? 'Unarmed'
}
