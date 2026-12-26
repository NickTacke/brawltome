import type { MatchSummaryContract } from '@brawltome/contracts'

export type RowMatch = MatchSummaryContract

export type RowPlayer = RowMatch['players'][number]

export type RowResult = { kind: 'won' } | { kind: 'lost' } | { kind: 'draw' } | { kind: 'place'; place: number }

export type RowView =
  | { kind: 'versus'; first: RowPlayer[]; second: RowPlayer[]; firstScore: number; secondScore: number }
  | { kind: 'freeForAll'; placed: RowPlayer[] }

export function sideOf(match: RowMatch, player: RowPlayer): number {
  return match.hasTeams ? player.team : player.slot
}

// a player can stand in a match twice under one id; what is told of them is all told of the first
export function entryOf(match: RowMatch, playerId: number | null): RowPlayer | null {
  // null is nobody, not the players without an id
  if (playerId === null) {
    return null
  }

  return match.players.find((player) => player.brawlhallaId === playerId) ?? null
}

function sidesOf(match: RowMatch): RowPlayer[][] {
  const bySide = new Map<number, RowPlayer[]>()

  for (const player of match.players) {
    const side = sideOf(match, player)

    bySide.set(side, [...(bySide.get(side) ?? []), player])
  }

  return [...bySide.values()]
}

function isTimed(match: RowMatch): boolean {
  return match.players.length > 0 && match.players.every((player) => player.score !== null)
}

function total(side: RowPlayer[], pick: (player: RowPlayer) => number): number {
  return side.reduce((sum, player) => sum + pick(player), 0)
}

// the winners first, then a timed match by score and a stock match by who has the most stocks left. the summary doesn't say when
// a stocked-out player went out, so two who lost every stock are told apart by their KOs; that orders the portraits,
// but isn't a place anyone can be told they finished in
function placeOrder(left: RowPlayer, right: RowPlayer): number {
  const byWin = Number(right.isWinner) - Number(left.isWinner)

  if (byWin !== 0) {
    return byWin
  }

  if (left.score !== null && right.score !== null) {
    return right.score - left.score
  }

  return left.deaths - right.deaths || right.kos - left.kos
}

// one more than the sides that scored more, so a tie shares a place, as teammates do
function placeOf(match: RowMatch, player: RowPlayer): number {
  const scores = sidesOf(match).map((side) => ({ side, score: total(side, scoreOf) }))
  const own = scores.find(({ side }) => side.includes(player))?.score ?? 0

  return 1 + scores.filter(({ score }) => score > own).length
}

function isWinning(side: RowPlayer[]): boolean {
  return side.some((player) => player.isWinner)
}

function scoreOf(player: RowPlayer): number {
  return player.score ?? 0
}

function fallsOf(player: RowPlayer): number {
  return player.deaths
}

// a timed match's points, or the stocks each side took. uneven sides don't have as many to take, so theirs are the
// stocks they have left
function scoresOf(match: RowMatch, first: RowPlayer[], second: RowPlayer[]): [number, number] {
  if (isTimed(match)) {
    return [total(first, scoreOf), total(second, scoreOf)]
  }

  const { stocks } = match

  if (stocks !== null && first.length !== second.length) {
    const leftOf = (side: RowPlayer[]) => side.length * stocks - total(side, fallsOf)

    return [leftOf(first), leftOf(second)]
  }

  return [total(second, fallsOf), total(first, fallsOf)]
}

// the visitor's side first in a match they played, the winners first otherwise
export function rowViewOf(match: RowMatch, yourId: number | null): RowView {
  const sides = sidesOf(match)

  if (sides.length !== 2) {
    return { kind: 'freeForAll', placed: [...match.players].sort(placeOrder) }
  }

  const you = entryOf(match, yourId)
  const leadsFirst = (side: RowPlayer[]) => (you ? side.includes(you) : isWinning(side))
  const [first, second] = leadsFirst(sides[0] ?? []) ? sides : [...sides].reverse()

  const firstSide = first ?? []
  const secondSide = second ?? []

  const [firstScore, secondScore] = scoresOf(match, firstSide, secondSide)

  return { kind: 'versus', first: firstSide, second: secondSide, firstScore, secondScore }
}

export function resultFor(match: RowMatch, yourId: number | null): RowResult | null {
  const you = entryOf(match, yourId)

  if (!you) {
    return null
  }

  // only scores give every side of a free for all a place; a stock one says who survived, not who went out first
  const isPlaced = sidesOf(match).length !== 2 && isTimed(match)

  if (isPlaced) {
    return { kind: 'place', place: placeOf(match, you) }
  }

  if (!you.isWinner) {
    return { kind: 'lost' }
  }

  const anotherSideWon = match.players.some((player) => player.isWinner && sideOf(match, player) !== sideOf(match, you))

  return anotherSideWon ? { kind: 'draw' } : { kind: 'won' }
}

// as players say it: whatever the game matched outside ranked, a free for all too
export function isUnranked({ isRanked, isCustom }: Pick<RowMatch, 'isRanked' | 'isCustom'>): boolean {
  return !isRanked && !isCustom
}

// as players say it: `Ranked 2v2`, `Custom FFA`
export function queueLabel(match: RowMatch): string {
  const sides = sidesOf(match)
  const size = sides.length === 2 ? `${sides[0]?.length ?? 1}v${sides[1]?.length ?? 1}` : 'FFA'

  if (match.isRanked) {
    return `Ranked ${size}`
  }

  return match.isCustom ? `Custom ${size}` : `Unranked ${size}`
}

// `now`, `12m`, `2h`, `3d`, `5w`, `2y`
export function shortAgo(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000)

  if (minutes < 1) {
    return 'now'
  }

  if (minutes < 60) {
    return `${minutes}m`
  }

  const hours = Math.floor(minutes / 60)

  if (hours < 24) {
    return `${hours}h`
  }

  const days = Math.floor(hours / 24)

  if (days < 7) {
    return `${days}d`
  }

  return days < 365 ? `${Math.floor(days / 7)}w` : `${Math.floor(days / 365)}y`
}
