import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { valueAt } from '@brawltome/replay-core'

// how every legend stands with nothing in hand. a match opens with it, before anybody has picked up a weapon, so
// it is the one pose that is in the art of every player of every match
const standing = { class: 'a__KickAnimation', name: 'Ready' }

// a step at which a player stands like that, at the first picture of it, so everybody is drawn alike. null when
// they never do
export function stanceStepOf(source: ReplayTimelineInput, slot: number): number | null {
  const runs = source.state.find((own) => own.slot === slot)?.animation ?? []

  const stood = runs.find(([, index, first]) => {
    const animation = index === null ? undefined : source.animations[index]

    return animation?.class === standing.class && animation.name === standing.name && Math.floor(first) === 0
  })

  return stood?.[0] ?? null
}

export function facesRightAt(source: ReplayTimelineInput, slot: number, step: number): boolean {
  return valueAt(source.state.find((own) => own.slot === slot)?.facingRight ?? [], step) ?? true
}
