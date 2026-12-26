import type { SummaryPlayer } from '@brawltome/contracts'
import { moveCode } from '../../review/move-notation'
import { isGadget } from '../../weapon-icon'
import type { MatchStory, StoryHit, StoryKo, StoryMoment } from '../match-story'
import { hardestFirst, momentsWonBy } from './own-moments'

// a move with how often it was pressed and what came of it
export type UsedMove = {
  hit: StoryHit
  uses: number
  landed: number
  damage: number
  kos: number
  // the openings it was part of: the stocks it took, then what it started, then the rest, each the hardest first
  moments: StoryMoment[]
}

export type UsedWeapon = {
  weapon: string
  // false for a gadget
  isWeapon: boolean
  damage: number
  moves: UsedMove[]
}

// a gadget is only ever thrown, so all of its hits are that one move
function momentsWith(won: StoryMoment[], weapon: string, code: string): StoryMoment[] {
  const isMove = (hit: Pick<StoryKo, 'weapon' | 'code'>) =>
    hit.weapon === weapon && (isGadget(weapon) || hit.code === code)

  const moments = hardestFirst(won.filter(({ hits }) => hits.some(isMove)))
  const took = moments.filter(({ ko }) => ko !== null && isMove(ko))
  const started = moments.filter(({ hits }) => hits[0] !== undefined && isMove(hits[0]))

  return [...new Set([...took, ...started, ...moments])]
}

// everything a player pressed, by the weapon it was done with: the weapon that did the most damage first, and of its
// moves the one that did. a gadget that hit nobody is left out
export function readUsedWeapons(story: MatchStory, player: SummaryPlayer): UsedWeapon[] {
  const won = momentsWonBy(story, player.slot)

  const weapons = player.weapons.map(({ weapon, isWeapon, damage }) => {
    const moves = player.moves
      .filter((move) => move.weapon === weapon && move.uses > 0)
      .map((move) => {
        const code = moveCode(move.label)
        const hit = { code, weapon, damage: move.damage, offsetMs: 0, isTrue: false }

        return {
          hit,
          uses: move.uses,
          landed: move.usesLanded,
          damage: move.damage,
          kos: move.kos,
          moments: momentsWith(won, weapon, code),
        }
      })
      .toSorted((left, right) => right.damage - left.damage || right.uses - left.uses)

    return { weapon, isWeapon, damage, moves }
  })

  return weapons
    .filter(({ isWeapon, moves }) => (isWeapon ? moves.length > 0 : moves.some(({ landed }) => landed > 0)))
    .toSorted((left, right) => right.damage - left.damage)
}
