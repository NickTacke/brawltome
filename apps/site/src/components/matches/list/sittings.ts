import type { ListMatch } from '../matches-model'
import { entryOf } from './match-row-model'
import { playedAtOf } from './played-at'
import { isInReach } from './sessions'

type Player = ListMatch['players'][number]

type WornLegend = Pick<Player, 'legendKey' | 'skinId'>

type KnownPlayer = Player & { brawlhallaId: number }

// whose sitting it is, with the legend they played in most of it
export type SittingPlayer = KnownPlayer & { mostPlayed: WornLegend }

// one or two players and the matches they played in a row, the newest first
export type Sitting = {
  // as they were in its newest match
  players: SittingPlayer[]
  matches: ListMatch[]
  // false while a match behind Show more may still belong to it
  isWhole: boolean
}

type Open = { matches: ListMatch[]; ids: Set<number> }

// a bot has no id, so two matches with one don't share a player
function isKnown(player: Player): player is KnownPlayer {
  return player.brawlhallaId !== null
}

function idsIn(match: ListMatch): Set<number> {
  return new Set(match.players.filter(isKnown).map((player) => player.brawlhallaId))
}

function shared(ids: Set<number>, match: ListMatch): Set<number> {
  const others = idsIn(match)

  return new Set([...ids].filter((id) => others.has(id)))
}

function reaches(sitting: Pick<Open, 'matches'>, match: ListMatch): boolean {
  const last = sitting.matches.at(-1)

  return last !== undefined && isInReach(last, match)
}

// whether what follows the list may go on with this run of matches in it
export function mayGoOn(run: Pick<Open, 'matches'>, matches: ListMatch[]): boolean {
  const last = run.matches.at(-1)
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

    return oldestKnown !== undefined && reaches(run, oldestKnown)
  }

  // those of an old patch all stand at its end, in no order
  return isOldestUnknown || reaches(run, oldest)
}

// the side that is in every match, the winners of the newest when both are
function playersOf({ matches, ids }: Open): KnownPlayer[] {
  const newest = matches[0]

  if (!newest) {
    return []
  }

  const common = newest.players.filter(isKnown).filter((player) => ids.has(player.brawlhallaId))
  const lead = common.find((player) => player.isWinner) ?? common[0]

  return common.filter((player) => player === lead || (newest.hasTeams && player.team === lead?.team))
}

// the latest of two played as often
function mostPlayedOf(matches: ListMatch[], player: KnownPlayer): WornLegend {
  const counts = new Map<string, number>()

  for (const match of matches) {
    const legendKey = entryOf(match, player.brawlhallaId)?.legendKey

    if (legendKey) {
      counts.set(legendKey, (counts.get(legendKey) ?? 0) + 1)
    }
  }

  const [mostPlayed] = [...counts].toSorted(([, left], [, right]) => right - left)

  const worn = matches.map((match) => entryOf(match, player.brawlhallaId))

  // matches come newest first, so this is the skin they wore last
  return worn.find((entry) => entry?.legendKey === mostPlayed?.[0]) ?? player
}

// matches come newest first; each joins the sitting whose players it shares, or starts one. `listed` is the list they
// were taken from, when it has others too
export function sittingsOf(matches: ListMatch[], isCut: boolean, listed: ListMatch[] = matches): Sitting[] {
  const open: Open[] = []

  for (const match of matches) {
    const joined = open.find((sitting) => reaches(sitting, match) && shared(sitting.ids, match).size > 0)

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
      mostPlayed: mostPlayedOf(sitting.matches, player),
    })),
    matches: sitting.matches,
    isWhole: !isCut || !mayGoOn(sitting, listed),
  }))
}
