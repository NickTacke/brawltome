import type { ListMatch } from '../matches-model'
import type { RowPlayer } from './match-row-model'
import { entryOf } from './match-row-model'
import { playedAtOf } from './played-at'

// whose sitting it is, with the legend they played in most of it
export type SittingPlayer = RowPlayer & { mostPlayedKey: string }

// one or two players and the matches they played in a row, the newest first
export type Sitting = {
  // as they were in its newest match
  players: SittingPlayer[]
  matches: ListMatch[]
  // false while a match behind Show more may still belong to it
  isWhole: boolean
}

// longer than this between two matches and it is another sitting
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

  if (!last) {
    return false
  }

  const areTimesKnown = playedAtOf(last) !== null && playedAtOf(match) !== null

  if (!areTimesKnown && last.patch !== match.patch) {
    return false
  }

  // without a time it goes by when it was read: one player's come in together, and on the current patch soon after
  const lastAt = playedAtOf(last) ?? last.parsedAt
  const matchAt = playedAtOf(match) ?? match.parsedAt

  return Math.abs(Date.parse(lastAt) - Date.parse(matchAt)) <= breakMs
}

// whether the list may go on with matches of this sitting
function mayGoOn(sitting: Open, matches: ListMatch[]): boolean {
  const last = sitting.matches.at(-1)
  const oldest = matches.at(-1)

  if (!last || !oldest) {
    return false
  }

  const isOldestUnknown = playedAtOf(oldest) === null

  // it stands at the end of an older patch, and what follows is older still
  if (isOldestUnknown && oldest.patch !== last.patch) {
    return false
  }

  if (playedAtOf(last) !== null) {
    const oldestKnown = matches.findLast((match) => playedAtOf(match) !== null)

    return oldestKnown !== undefined && isInReach(sitting, oldestKnown)
  }

  // those of an old patch all stand at its end, in no order
  return isOldestUnknown || isInReach(sitting, oldest)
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

// the latest of two played as often
function mostPlayedKeyOf(matches: ListMatch[], player: RowPlayer): string {
  const counts = new Map<string, number>()

  for (const match of matches) {
    const legendKey = entryOf(match, player.brawlhallaId)?.legendKey

    if (legendKey) {
      counts.set(legendKey, (counts.get(legendKey) ?? 0) + 1)
    }
  }

  const [mostPlayed] = [...counts].toSorted(([, left], [, right]) => right - left)

  return mostPlayed?.[0] ?? player.legendKey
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

  return open.map((sitting) => ({
    players: playersOf(sitting).map((player) => ({
      ...player,
      mostPlayedKey: mostPlayedKeyOf(sitting.matches, player),
    })),
    matches: sitting.matches,
    isWhole: !isCut || !mayGoOn(sitting, matches),
  }))
}
