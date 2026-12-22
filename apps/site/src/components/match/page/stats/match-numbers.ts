import type { MatchPlayer } from '../../match-players'
import type { MatchStory, StoryKo, StoryOpening } from '../match-story'
import type { LandedString } from '../strings/landed-strings'
import { readStrings } from '../strings/landed-strings'

export type PlayerNumbers = {
  slot: number
  damage: number
  kos: StoryKo[]
  openings: StoryOpening[]
  accuracy: number
  best: LandedString | null
}

export type MatchNumbers = {
  rows: Array<{ matchPlayer: MatchPlayer; numbers: PlayerNumbers }>
  most: { damage: number; kos: number; openings: number; accuracy: number; best: number }
}

function numbersOf({ slot, player, insight }: MatchPlayer, story: MatchStory): PlayerNumbers {
  const { swings, swingsHit } = insight.oddities

  return {
    slot,
    damage: player.damageDealt,
    kos: story.kos.filter((ko) => ko.killer === slot && !ko.isByTeammate),
    openings: story.openings.filter((opening) => opening.attacker === slot),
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

// the string of a player that did the most damage
export function bestStringOf(story: MatchStory, slot: number): LandedString | null {
  return readStrings(story, slot).toSorted((left, right) => right.damage - left.damage)[0] ?? null
}
