import type { StoryHit, StoryMoment } from '../match-story'

// a move with how often it was the one: the player's own that got them hit, or the one that got them in
export type CountedMove = { hit: StoryHit; count: number }

// what is said under a picture of one of the times: what the hit player was doing, said of the player or of their
// enemy, or the damage the hit player was on
export type Caption = 'own' | 'theirs' | 'enemy-damage'

// one thing about a player's match, with every time it happened: something that cost them, or something that worked
export type Finding = {
  key: string
  title: string
  count: number
  // what the times came to, which the findings are ranked by. for a stock that went early, the damage it still had
  // in it
  damage: number
  // its openings are in the other findings too, so its damage doesn't stand with theirs
  isCountedElsewhere: boolean
  // what there is to say beside the damage
  note: string | null
  // the damage a stock went at, for one that went early
  koDamage: number | null
  moves: CountedMove[]
  // the hardest first
  moments: StoryMoment[]
  caption: Caption
}

const movesKept = 4

// the moves that were it most often, the most first
export function countMoves(hits: StoryHit[]): CountedMove[] {
  const moves: CountedMove[] = []

  for (const hit of hits) {
    const known = moves.find((move) => move.hit.code === hit.code && move.hit.weapon === hit.weapon)

    if (known) {
      known.count += 1
    } else {
      moves.push({ hit, count: 1 })
    }
  }

  return moves.toSorted((left, right) => right.count - left.count).slice(0, movesKept)
}

export function rankFindings(findings: Finding[]): Finding[] {
  return findings.toSorted((left, right) => right.damage - left.damage)
}
