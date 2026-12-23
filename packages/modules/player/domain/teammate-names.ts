import { isUsablePlayerName } from './canonical-name'
import type { V0RankedSnapshot } from './ranked-profile'

export type TeammateName = { brawlhallaId: number; playerName: string }

type NamedTeam = Pick<V0RankedSnapshot['fixedTeams'][number], 'brawlhallaIdOne' | 'brawlhallaIdTwo' | 'teamName'>
type TeamNameSource = Pick<V0RankedSnapshot, 'brawlhallaId' | 'name'> & { fixedTeams: readonly NamedTeam[] }

// a player has up to a few dozen teams; the cap keeps a refresh to one bounded write
export const maxTeammateNamesPerRefresh = 50

// plain spaces only, the same as btrim in db/names/teammate-name-signals.ts. trim() also removes U+00A0, which is the
// second half of a letter in a mojibake name ("à" arrives as "Ã" and U+00A0)
function trimSpaces(value: string): string {
  return value.replaceAll(/^ +| +$/g, '')
}

// V0 names a team "One+Two", in the order of brawlhalla_id_one and brawlhalla_id_two
function teammateNameIn(team: NamedTeam, ownerId: number, ownerName: string): TeammateName | null {
  const halves = team.teamName.split('+').map(trimSpaces)

  // a name can contain "+", and then nothing says where one name ends
  if (halves.length !== 2) {
    return null
  }

  const isOwnerFirst = team.brawlhallaIdOne === ownerId
  const ownerHalf = halves[isOwnerFirst ? 0 : 1]
  const teammateHalf = halves[isOwnerFirst ? 1 : 0]

  // the same response names the owner: a team name that disagrees about them is not trusted about the teammate
  if (ownerHalf !== ownerName) {
    return null
  }

  const brawlhallaId = isOwnerFirst ? team.brawlhallaIdTwo : team.brawlhallaIdOne

  if (!isUsablePlayerName(teammateHalf, brawlhallaId)) {
    return null
  }

  return { brawlhallaId, playerName: teammateHalf }
}

export function readTeammateNames(snapshot: TeamNameSource): TeammateName[] {
  const ownerName = trimSpaces(snapshot.name ?? '')

  if (!ownerName) {
    return []
  }

  const names: TeammateName[] = []

  for (const team of snapshot.fixedTeams) {
    const name = teammateNameIn(team, snapshot.brawlhallaId, ownerName)

    if (name) {
      names.push(name)
    }

    if (names.length === maxTeammateNamesPerRefresh) {
      break
    }
  }

  return names
}
