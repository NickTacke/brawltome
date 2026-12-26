import type { SummaryPlayer } from '@brawltome/contracts'
import type { MatchStory, StoryMoment } from '../match-story'
import { hardestFirst, momentsLostBy } from '../player/own-moments'

// an opening an enemy won while the player was attacking, with the weapon of that attack where the insights name it
export type BeatenAttack = { moment: StoryMoment; weapon: string | null }

// attacks that got their player hit: a miss that was punished, and one that lost to another
const beatenKinds = new Set(['whiff', 'swing'])

// the lead names an attack as `Katars side light`: the weapon as players call it, then the move
function weaponOf(action: string, { weapons, moves }: SummaryPlayer): string | null {
  const lowered = action.toLowerCase()

  const move = moves.find(({ weapon, label }) => {
    const held = weapons.find((entry) => entry.weapon === weapon)

    return held !== undefined && `${held.label} ${label}`.toLowerCase() === lowered
  })

  return move?.weapon ?? null
}

// every opening a player lost on an attack of their own, the biggest first
export function readBeatenAttacks(story: MatchStory, player: SummaryPlayer): BeatenAttack[] {
  return hardestFirst(momentsLostBy(story, player.slot)).flatMap((moment) => {
    const { lead } = moment

    return lead?.action && beatenKinds.has(lead.kind) ? { moment, weapon: weaponOf(lead.action, player) } : []
  })
}
