// what the page says of a string and of a weapon. counted is never called true
import type { Codex, CodexEntry, CodexWeapon } from './codex'
import { canBeDodged, entryName, pairOf } from './codex'
import { trueRangeOf } from './true-range'

const countOf = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`

export function trueLine(trueAt: number[]): string {
  const range = trueRangeOf(trueAt)

  return range ? `True at ${range.from}–${range.to}%` : ''
}

export function proofLine(entry: CodexEntry): string {
  const { isPlayable, trueAt, landed, noTime } = entry

  if (isPlayable) {
    return trueLine(trueAt)
  }

  return canBeDodged(entry)
    ? `They can dodge it. ${noTime} of ${landed}`
    : `${noTime} of ${landed} with no time to dodge`
}

// nothing where nobody was counted
export const playersLine = ({ players }: CodexEntry) => (players > 0 ? countOf(players, 'player') : '')

// what matches say of a combo that is played here
export function landedLine(entry: CodexEntry, matches: number): string {
  const { landed, noTime, isPairOnly } = entry

  if (landed === 0) {
    return `Nobody landed it in ${matches} matches.`
  }

  const counted = `${noTime} of ${landed} with no time to dodge.`

  return isPairOnly ? `${entryName({ inputs: pairOf(entry) })} in matches: ${counted}` : `Players land it: ${counted}`
}

// and of one that is only watched
export function countedLine({ landed, noTime, players }: CodexEntry, matches: number): string {
  const times = `Landed ${countOf(landed, 'time')} in ${matches} matches.`

  return `${times} No time to dodge in ${noTime}. ${countOf(players, 'player')}.`
}

// too few matches to tell a habit of one player from the weapon
const fewestMatches = 30
// so few without time to dodge that it is worth saying
const isMostlyDodged = ({ followUps, noTime }: CodexWeapon) => noTime * 20 < followUps

export function weaponLine(weapon: CodexWeapon, { entries }: Codex): string {
  const own = entries.filter((entry) => entry.weapon === weapon.weapon)

  if (own.some(({ isPlayable }) => isPlayable)) {
    return 'true in the game'
  }

  const counted = `${weapon.followUps} follow-ups in ${weapon.matches} matches`

  if (own.length > 0) {
    return isMostlyDodged(weapon) ? `${counted}. ${weapon.noTime} with no time to dodge.` : counted
  }

  return weapon.matches < fewestMatches ? `${counted}. Too few to say anything yet.` : `${counted}. None looked at yet.`
}
