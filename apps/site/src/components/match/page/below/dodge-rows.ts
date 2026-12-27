import type { PartCount } from './dodge-parts'
import { capitalised, groupWords } from './dodge-parts'
import { reasonNames, workedWords } from './dodge-words'
import type { Dodge, DodgeEnd, DodgeReason } from './dodges'
import { dodgeReasons } from './dodges'
import { costWord } from './way-counts'

// the picture and the film of a reason begin with what it cost, or with what came of it when it cost nothing
const costlyFirst: DodgeEnd[] = ['lost', 'hit', 'nothing', 'worked']
const goodFirst: DodgeEnd[] = ['worked', 'nothing', 'hit', 'lost']

// the move that punished a dodge, and who landed it
export type Punish = { code: string; weapon: string; attacker: number }

export type PunishMove = Punish & { count: number }

// some of a player's dodges with the one thing said about them, as the section's picture shows them
export type ToldSet = {
  key: string
  name: string
  // the one in the picture first
  dodges: Dodge[]
  // the one thing said about them: how many of them, and what happened to those
  figure: number
  word: string
  // punished or lost: what the reasons are ordered by
  cost: number
  // the moves that punished them, the most used first
  by: PunishMove[]
}

// a row of the section's list: one reason's dodges, or all of them, which has no reason
export type DodgeRow = ToldSet & { reason: DodgeReason | null }

export type DodgeRead = { damageOf: (dodge: Dodge) => number; punishOf: (dodge: Dodge) => Punish | null }

function count(dodges: Dodge[], end: DodgeEnd): number {
  return dodges.filter((dodge) => dodge.end === end).length
}

// dodges that cost something say what they cost. a reason that cost nothing says what came of it, where something
// did, and else that none were punished
function statementOf(reason: DodgeReason | null, dodges: Dodge[]): Pick<ToldSet, 'figure' | 'word'> {
  const cost = { punished: count(dodges, 'hit'), lost: count(dodges, 'lost') }
  const word = costWord(cost)
  const worked = count(dodges, 'worked')
  const workedWord = reason === null ? '' : workedWords[reason]

  if (word || !workedWord || worked === 0) {
    return { figure: cost.punished + cost.lost, word: word ?? 'punished' }
  }

  return { figure: worked, word: workedWord }
}

function movesOf(dodges: Dodge[], punishOf: DodgeRead['punishOf']): PunishMove[] {
  const moves = new Map<string, PunishMove>()

  for (const dodge of dodges) {
    const punish = punishOf(dodge)
    const key = punish ? `${punish.attacker} ${punish.weapon} ${punish.code}` : ''
    const known = moves.get(key)

    if (punish) {
      moves.set(key, { ...punish, count: (known?.count ?? 0) + 1 })
    }
  }

  return [...moves.values()].toSorted((left, right) => right.count - left.count)
}

function tell(reason: DodgeReason | null, dodges: Dodge[], { damageOf, punishOf }: DodgeRead): DodgeRow {
  const cost = count(dodges, 'hit') + count(dodges, 'lost')
  const order = cost > 0 ? costlyFirst : goodFirst

  const sorted = dodges.toSorted(
    (left, right) => order.indexOf(left.end) - order.indexOf(right.end) || damageOf(right) - damageOf(left),
  )

  return {
    key: reason ?? 'all',
    reason,
    name: reason === null ? 'All dodges' : reasonNames[reason],
    dodges: sorted,
    ...statementOf(reason, dodges),
    cost,
    by: movesOf(sorted, punishOf),
  }
}

// the dodges of a row that went one way or to one side, told as the row is. they had no one job, so the figure is
// always what they cost. who is the enemy in words
export function tellPart(row: DodgeRow, count: PartCount, who: string, { punishOf }: DodgeRead): ToldSet {
  const cost = count.punished + count.lost
  const words = groupWords(count.group, who)

  return {
    key: `${row.key} ${count.group}`,
    name: row.reason === null ? capitalised(words) : `${row.name}, ${words}`,
    dodges: count.dodges,
    figure: cost,
    word: costWord(count) ?? 'punished',
    cost,
    by: movesOf(count.dodges, punishOf),
  }
}

// the dodges nothing explains are what is left over, so their row is the last whatever they cost
export const remainderReason: DodgeReason = 'other'

// the section's list: all dodges first, then every reason the player dodged for, the one that cost them most first
export function readRows(dodges: Dodge[], read: DodgeRead): DodgeRow[] {
  const reasons = dodgeReasons.flatMap((reason) => {
    const own = dodges.filter((dodge) => dodge.reason === reason)

    return own.length > 0 ? [tell(reason, own, read)] : []
  })

  const ordered = reasons.toSorted(
    (left, right) =>
      Number(left.reason === remainderReason) - Number(right.reason === remainderReason) ||
      right.cost - left.cost ||
      right.cost / right.dodges.length - left.cost / left.dodges.length ||
      right.dodges.length - left.dodges.length,
  )

  return dodges.length > 0 ? [tell(null, dodges, read), ...ordered] : []
}
