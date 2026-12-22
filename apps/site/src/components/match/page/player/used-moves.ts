import type { SummaryPlayer } from '@brawltome/contracts'
import type { MatchStory, StoryHit, StoryMoment } from '../match-story'
import { insightCode } from '../replay/cast-code'
import { hardestFirst, momentsWonBy } from './own-moments'

// a move with how often it was pressed and what came of it
export type UsedMove = {
  hit: StoryHit
  uses: number
  landed: number
  damage: number
  kos: number
  // the openings it was part of, the hardest first
  moments: StoryMoment[]
}

export type UsedWeapon = {
  weapon: string
  // false for a gadget
  isWeapon: boolean
  damage: number
  moves: UsedMove[]
}

// a hit of a greatsword string by the direction that was pressed for it, as in `nbridge` or `sender`
const greatswordString = /^([nsd])(?:bridge|ender)$/

// the match counts moves by what was pressed, while an opening names some by what hit
function pressedCode(code: string): string {
  if (code === 'thrown') {
    return 'throw'
  }

  const direction = greatswordString.exec(code)?.[1]

  return direction ? `${direction}light` : code
}

function momentsWith(won: StoryMoment[], weapon: string, code: string): StoryMoment[] {
  return hardestFirst(
    won.filter(({ hits }) => hits.some((hit) => hit.weapon === weapon && pressedCode(hit.code) === code)),
  )
}

// everything a player pressed, by the weapon it was done with: the weapon that did the most damage first, and of its
// moves the one that did. a gadget that hit nobody is left out
export function readUsedWeapons(story: MatchStory, player: SummaryPlayer): UsedWeapon[] {
  const won = momentsWonBy(story, player.slot)

  const weapons = player.weapons.map(({ weapon, isWeapon, damage }) => {
    const moves = player.moves
      .filter((move) => move.weapon === weapon && move.uses > 0)
      .map((move) => {
        const code = insightCode(move.label)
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
