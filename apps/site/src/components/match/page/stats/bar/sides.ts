import type { MatchPlayer } from '../../../match-players'

// who is with a player and who is against them
export type Around = { withThem: MatchPlayer[]; against: MatchPlayer[] }

export function aroundOf(players: MatchPlayer[], picked: MatchPlayer): Around {
  const others = players.filter(({ slot }) => slot !== picked.slot)

  return {
    withThem: others.filter(({ player }) => player.side === picked.player.side),
    against: others.filter(({ player }) => player.side !== picked.player.side),
  }
}
