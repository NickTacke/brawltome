import type { MatchPlayer } from '../../match-players'
import type { MatchStory, StoryKo, StoryOpening } from '../match-story'
import type { TeamHit } from '../replay/team-hits'
import type { TeamDamage } from './team-damage'
import { readTeamDamage } from './team-damage'

export type PlayerNumbers = {
  slot: number
  damage: number
  // the enemy stocks taken, in the order they went
  kos: StoryKo[]
  // the biggest first
  openings: StoryOpening[]
  accuracy: number
  team: TeamDamage
}

export type MatchNumbers = {
  rows: Array<{ matchPlayer: MatchPlayer; numbers: PlayerNumbers }>
  most: { damage: number; openings: number; accuracy: number }
  hasTeamDamage: boolean
}

export function hasTeamDamage({ damage }: TeamDamage): boolean {
  return Math.round(damage) > 0
}

function numbersOf({ slot, player, insight }: MatchPlayer, story: MatchStory, team: TeamDamage): PlayerNumbers {
  const { swings, swingsHit } = insight.oddities
  const openings = story.openings.filter((opening) => opening.attacker === slot)

  return {
    slot,
    damage: player.damageDealt,
    kos: story.kos.filter((ko) => ko.killer === slot && !ko.isByTeammate),
    openings: openings.toSorted((left, right) => right.damage - left.damage),
    accuracy: swings > 0 ? swingsHit / swings : 0,
    team,
  }
}

// the team hits come with the replay; without them the team damage is a number alone
export function readMatchNumbers(
  matchPlayers: MatchPlayer[],
  story: MatchStory,
  teamHits: TeamHit[] = [],
): MatchNumbers {
  const teams = readTeamDamage(matchPlayers, story, teamHits)

  const rows = matchPlayers.flatMap((matchPlayer) => {
    const team = teams.find(({ player }) => player.slot === matchPlayer.slot)

    return team ? { matchPlayer, numbers: numbersOf(matchPlayer, story, team) } : []
  })

  const mostOf = (read: (numbers: PlayerNumbers) => number) => Math.max(0, ...rows.map(({ numbers }) => read(numbers)))

  return {
    rows,
    most: {
      damage: mostOf(({ damage }) => damage),
      openings: mostOf(({ openings }) => openings.length),
      accuracy: mostOf(({ accuracy }) => accuracy),
    },
    hasTeamDamage: rows.some(({ numbers }) => hasTeamDamage(numbers.team)),
  }
}
