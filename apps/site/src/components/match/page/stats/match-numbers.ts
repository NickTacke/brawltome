import type { MatchPlayer } from '../../match-players'
import type { MatchStory, StoryHit, StoryKo, StoryOpening } from '../match-story'

export type WeaponShare = { weapon: string; label: string; damage: number }

// a string by the opening it began with, with every enemy it hit, and its moves and damage on all of them
export type BestString = { opening: StoryOpening; targets: number[]; hits: StoryHit[]; damage: number }

export type PlayerNumbers = {
  slot: number
  damage: number
  // what each weapon did of it, the one with the most first
  weapons: WeaponShare[]
  kos: StoryKo[]
  openings: StoryOpening[]
  // the damage an opening led to on average
  perOpening: number
  swings: number
  landed: number
  accuracy: number
  best: BestString | null
}

export type MatchNumbers = {
  rows: Array<{ matchPlayer: MatchPlayer; numbers: PlayerNumbers }>
  most: { damage: number; kos: number; openings: number; accuracy: number; best: number }
}

function numbersOf({ slot, player, insight }: MatchPlayer, story: MatchStory): PlayerNumbers {
  const { swings, swingsHit } = insight.oddities
  const openings = story.openings.filter((opening) => opening.attacker === slot)
  const damage = openings.reduce((total, opening) => total + opening.damage, 0)

  return {
    slot,
    damage: player.damageDealt,
    weapons: player.weapons
      .map(({ weapon, label, damage: done }) => ({ weapon, label, damage: done }))
      .filter((weapon) => Math.round(weapon.damage) > 0)
      .toSorted((left, right) => right.damage - left.damage),
    kos: story.kos.filter((ko) => ko.killer === slot && !ko.isByTeammate),
    openings,
    perOpening: openings.length > 0 ? damage / openings.length : 0,
    swings,
    landed: swingsHit,
    accuracy: swings > 0 ? swingsHit / swings : 0,
    best: bestStringOf(story, slot),
  }
}

export function readMatchNumbers(matchPlayers: MatchPlayer[], story: MatchStory): MatchNumbers {
  const rows = matchPlayers.map((matchPlayer) => ({ matchPlayer, numbers: numbersOf(matchPlayer, story) }))
  const mostOf = (read: (numbers: PlayerNumbers) => number) => Math.max(0, ...rows.map(({ numbers }) => read(numbers)))

  return {
    rows,
    most: {
      damage: mostOf(({ damage }) => damage),
      kos: mostOf(({ kos }) => kos.length),
      openings: mostOf(({ openings }) => openings.length),
      accuracy: mostOf(({ accuracy }) => accuracy),
      best: mostOf(({ best }) => best?.damage ?? 0),
    },
  }
}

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

function onEveryone(opening: StoryOpening, own: StoryOpening[]): BestString {
  const alongside = own.filter(
    ({ target, startMs }) => target !== opening.target && startMs >= opening.startMs && startMs <= opening.endMs,
  )

  return {
    opening,
    targets: [...new Set([opening.target, ...alongside.map(({ target }) => target)])],
    hits: movesOf([opening, ...alongside]),
    damage: alongside.reduce((total, other) => total + other.damage, opening.damage),
  }
}

// the string of a player that did the most damage. one hit alone is no string
export function bestStringOf({ openings }: MatchStory, slot: number): BestString | null {
  const own = openings.filter((opening) => opening.attacker === slot)

  const strings = own.filter((opening) => opening.hits.length > 1).map((opening) => onEveryone(opening, own))

  return strings.toSorted((left, right) => right.damage - left.damage)[0] ?? null
}
