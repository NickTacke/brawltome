import type { CauseRecord, PunishCause } from '@brawltome/contracts'
import type { StoryOpening } from '../match-story'

export type LedgerRow = {
  cause: PunishCause
  label: string
  won: StoryOpening[]
  lost: StoryOpening[]
  damageWon: number
  damageLost: number
  // of the two as they are shown, in whole numbers
  netDamage: number
}

export type OpeningLedger = {
  // the kinds of opening that happened, the one that paid the player best first
  rows: LedgerRow[]
  won: number
  lost: number
  // the most damage on one side of one row, which the longest bar stands for
  longestDamage: number
}

function damageOf(openings: StoryOpening[]): number {
  return openings.reduce((total, opening) => total + opening.damage, 0)
}

// one enemy's openings stay together, so a side of a row shows who it went to or came from
function byEnemyThenTime(enemyOf: (opening: StoryOpening) => number) {
  return (left: StoryOpening, right: StoryOpening) => enemyOf(left) - enemyOf(right) || left.startMs - right.startMs
}

function rowOf({ cause, label }: CauseRecord, openings: StoryOpening[], slot: number): LedgerRow {
  const ofCause = openings.filter((opening) => opening.cause === cause)
  const won = ofCause.filter(({ attacker }) => attacker === slot).toSorted(byEnemyThenTime(({ target }) => target))
  const lost = ofCause.filter(({ target }) => target === slot).toSorted(byEnemyThenTime(({ attacker }) => attacker))
  const damageWon = damageOf(won)
  const damageLost = damageOf(lost)

  return { cause, label, won, lost, damageWon, damageLost, netDamage: Math.round(damageWon) - Math.round(damageLost) }
}

function sum(rows: LedgerRow[], read: (row: LedgerRow) => number): number {
  return rows.reduce((total, row) => total + read(row), 0)
}

// the causes name every kind of opening and carry its label; the openings are the whole match's
export function readOpeningLedger(openings: StoryOpening[], causes: CauseRecord[], slot: number): OpeningLedger {
  const rows = causes
    .map((record) => rowOf(record, openings, slot))
    .filter((row) => row.won.length + row.lost.length > 0)
    .toSorted((left, right) => right.netDamage - left.netDamage || right.won.length - left.won.length)

  return {
    rows,
    won: sum(rows, (row) => row.won.length),
    lost: sum(rows, (row) => row.lost.length),
    longestDamage: Math.max(0, ...rows.flatMap((row) => [row.damageWon, row.damageLost])),
  }
}
