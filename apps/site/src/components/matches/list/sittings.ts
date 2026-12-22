import type { ListMatch } from '../matches-model'
import type { RowPlayer } from './match-row-model'

// one or two players and the matches they played in a row, the newest first
export type Sitting = {
  // whose sitting it is, as they were in its newest match
  players: RowPlayer[]
  matches: ListMatch[]
  // false while a match behind Show more may still belong to it
  isWhole: boolean
}

// longer than this without an upload and it is another sitting
const breakMs = 45 * 60_000

type Open = { matches: ListMatch[]; ids: Set<number> }

function idsIn(match: ListMatch): Set<number> {
  return new Set(match.players.map((player) => player.brawlhallaId))
}

function shared(ids: Set<number>, match: ListMatch): Set<number> {
  const others = idsIn(match)

  return new Set([...ids].filter((id) => others.has(id)))
}

function isInReach(sitting: Open, match: ListMatch): boolean {
  const last = sitting.matches.at(-1)

  return last !== undefined && Date.parse(last.parsedAt) - Date.parse(match.parsedAt) <= breakMs
}

// the side that is in every match, the winners of the newest when both are
function playersOf({ matches, ids }: Open): RowPlayer[] {
  const newest = matches[0]

  if (!newest) {
    return []
  }

  const common = newest.players.filter((player) => ids.has(player.brawlhallaId))
  const lead = common.find((player) => player.isWinner) ?? common[0] ?? newest.players[0]

  return common.filter((player) => player === lead || (newest.hasTeams && player.team === lead?.team))
}

// matches come newest first; each joins the sitting whose players it shares, or starts one
export function sittingsOf(matches: ListMatch[], isCut: boolean): Sitting[] {
  const open: Open[] = []

  for (const match of matches) {
    const joined = open.find((sitting) => isInReach(sitting, match) && shared(sitting.ids, match).size > 0)

    if (joined) {
      joined.ids = shared(joined.ids, match)
      joined.matches.push(match)
    } else {
      open.push({ matches: [match], ids: idsIn(match) })
    }
  }

  const oldest = matches.at(-1)

  return open.map((sitting) => ({
    players: playersOf(sitting),
    matches: sitting.matches,
    isWhole: !isCut || !oldest || !isInReach(sitting, oldest),
  }))
}
