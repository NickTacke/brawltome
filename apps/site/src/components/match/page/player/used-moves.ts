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

export type UsedWeapon = { weapon: string; damage: number; moves: UsedMove[] }

function momentsWith(won: StoryMoment[], weapon: string, code: string): StoryMoment[] {
  return hardestFirst(won.filter(({ hits }) => hits.some((hit) => hit.weapon === weapon && hit.code === code)))
}

// everything a player pressed, by the weapon it was done with: the weapon that did the most damage first, and of its
// moves the one that did
export function readUsedWeapons(story: MatchStory, player: SummaryPlayer): UsedWeapon[] {
  const won = momentsWonBy(story, player.slot)

  const weapons = player.weapons.map(({ weapon, damage }) => {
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

    return { weapon, damage, moves }
  })

  return weapons.filter(({ moves }) => moves.length > 0).toSorted((left, right) => right.damage - left.damage)
}
