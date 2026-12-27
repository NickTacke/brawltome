import type { MatchPlayer } from './match-players'

// what the page knows of who is looking: their own verified player, and the player whose page they opened the
// match from. each is null when it isn't known, or not yet
export type KnownPlayers = {
  ownId: number | null
  cameFromId: number | null
  // nothing more will be learned: the account has been read
  isFinal: boolean
}

function playerWithId(players: MatchPlayer[], brawlhallaId: number | null): MatchPlayer | undefined {
  return brawlhallaId === null ? undefined : players.find(({ player }) => player.brawlhallaId === brawlhallaId)
}

function firstLoserOf(players: MatchPlayer[]): MatchPlayer | undefined {
  return players.find(({ player }) => !player.isWinner) ?? players[0]
}

// the visitor's own player in this match, if they played in it
export function ownPlayerOf(players: MatchPlayer[], { ownId }: KnownPlayers): MatchPlayer | undefined {
  return playerWithId(players, ownId)
}

// the player a match opens on: the visitor's own, else the one whose page they came from, else the first who
// lost, whose stocks and review have the most to say
export function openingPlayerOf(players: MatchPlayer[], known: KnownPlayers): MatchPlayer | undefined {
  return ownPlayerOf(players, known) ?? playerWithId(players, known.cameFromId) ?? firstLoserOf(players)
}
