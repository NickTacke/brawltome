import type { LeaderboardEntry } from '@brawltome/contracts'
import { fixEncoding } from '../../lib'
import type { Dressed, EntryPlayer } from '../home/entry-players'
import { entryPlayers } from '../home/entry-players'

// on a legend's board the ratings are the player's on that legend, and ownRating is their 1v1 Elo
export type BoardEntry = Dressed<LeaderboardEntry & { ownRating?: number }>

type Identified = Pick<LeaderboardEntry, 'identity'>

// names a row in the address, so it stays marked when the player moves a place. a number for one player, because the
// router puts quotes around a string of digits
export type RowKey = number | string

export function rowKey(entry: Identified): RowKey {
  const [first, second] = entryPlayers(entry)

  return second ? `${first.brawlhallaId}-${second.brawlhallaId}` : first.brawlhallaId
}

export function parseRowKey(value: unknown): RowKey | undefined {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? value : undefined
  }

  return typeof value === 'string' && /^\d+-\d+$/.test(value) ? value : undefined
}

export function rowElementId(key: RowKey): string {
  return `row-${key}`
}

export function teamName(entry: Identified): string {
  return entryPlayers(entry)
    .map(({ name }) => fixEncoding(name))
    .join(' & ')
}

export function dayRecord({ dayChange }: LeaderboardEntry): string | null {
  if (!dayChange || dayChange.wins + dayChange.losses === 0) {
    return null
  }

  return `${dayChange.wins}W ${dayChange.losses}L in 24 h`
}

export function placeMoveTitle(placesClimbed: number): string {
  const places = Math.abs(placesClimbed)

  return `${placesClimbed > 0 ? 'Up' : 'Down'} ${places} ${places === 1 ? 'place' : 'places'} in 24 h`
}

// teammates in the same guild name it once
export function distinctGuilds(players: EntryPlayer[]): Array<{ id: number; name: string }> {
  const guilds = players.flatMap(({ guild }) => (guild ? [guild] : []))

  return guilds.filter(({ id }, index) => guilds.findIndex((guild) => guild.id === id) === index)
}
