import type { SummaryPlayer } from '@brawltome/contracts'
import { weaponMoveCode } from '../../review/move-notation'
import type { StoryHit } from '../match-story'

// the lead names a move as `Rocket Lance side air`: the weapon as players call it, then the move
export function moveOf(action: string, { weapons }: SummaryPlayer): StoryHit {
  const lowered = action.toLowerCase()
  const held = weapons.find(({ label }) => lowered.startsWith(`${label.toLowerCase()} `))
  const code = weaponMoveCode(action).split(' ').at(-1) ?? lowered

  return { code, weapon: held?.weapon ?? '', damage: 0, offsetMs: 0, isTrue: false }
}
