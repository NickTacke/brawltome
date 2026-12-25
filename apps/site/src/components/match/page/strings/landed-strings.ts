import type { MatchStory, StoryHit, StoryOpening } from '../match-story'

// a string by the openings it was made of, the one it began with first: one for every enemy it hit. its moves and its
// damage are those on all of them
export type LandedString = { openings: StoryOpening[]; hits: StoryHit[]; damage: number }

// one move reaches two enemies within this
const sameMoveMs = 700

type Landed = { hit: StoryHit; timeMs: number; targets: number[] }

// the moves of a string in the order they landed. a move that hit two enemies at once is one move
function movesOf(openings: StoryOpening[]): StoryHit[] {
  const landed = openings
    .flatMap(({ target, startMs, hits }) => hits.map((hit) => ({ hit, timeMs: startMs + hit.offsetMs, target })))
    .toSorted((left, right) => left.timeMs - right.timeMs)

  const moves: Landed[] = []

  for (const { hit, timeMs, target } of landed) {
    const same = moves.find(
      (move) =>
        move.hit.code === hit.code &&
        move.hit.move === hit.move &&
        move.hit.weapon === hit.weapon &&
        timeMs - move.timeMs <= sameMoveMs &&
        !move.targets.includes(target),
    )

    if (same) {
      same.hit = { ...same.hit, damage: same.hit.damage + hit.damage }
      same.targets.push(target)
    } else {
      moves.push({ hit, timeMs, targets: [target] })
    }
  }

  const startMs = moves[0]?.timeMs ?? 0

  return moves.map(({ hit, timeMs }) => ({ ...hit, offsetMs: timeMs - startMs }))
}

// an opening that began while another was going on is the same string on a second enemy
function byString(openings: StoryOpening[]): StoryOpening[][] {
  const strings: StoryOpening[][] = []

  for (const opening of openings.toSorted((left, right) => left.startMs - right.startMs)) {
    const last = strings.at(-1)
    const first = last?.[0]

    if (last && first && opening.startMs <= first.endMs && opening.target !== first.target) {
      last.push(opening)
    } else {
      strings.push([opening])
    }
  }

  return strings
}

// the strings a player landed, in the order they happened. one hit alone is no string
export function readStrings({ openings }: MatchStory, slot: number): LandedString[] {
  return byString(openings.filter(({ attacker }) => attacker === slot))
    .map((own) => ({
      openings: own,
      hits: movesOf(own),
      damage: own.reduce((total, { damage }) => total + damage, 0),
    }))
    .filter(({ hits }) => hits.length > 1)
}
