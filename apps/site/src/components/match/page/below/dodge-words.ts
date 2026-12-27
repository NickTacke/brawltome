import type { Dodge, DodgeReason } from './dodges'

export const reasonNames: Record<DodgeReason, string> = {
  string: 'After a hit',
  cancel: 'Gravity cancel',
  swing: 'Through an attack',
  chase: 'Chase dodge',
  back: 'Back to the stage',
  other: 'No clear reason',
}

// what a dodge that did its job is called, for each reason that has a job
export const workedWords: Record<DodgeReason, string> = {
  string: 'got away',
  cancel: 'landed',
  swing: 'dodged',
  chase: 'landed',
  back: 'got back',
  other: '',
}

// what a dodge is called that didn't do its job and was not punished for it. one made for no clear reason had nothing
// to do but go unpunished
const idleWords: Record<DodgeReason, string> = {
  string: 'not punished',
  cancel: 'missed',
  swing: 'not punished',
  chase: 'missed',
  back: "didn't get back",
  other: 'not punished',
}

// what came of one dodge, for the line under its picture
export function cameOf({ reason, end }: Dodge): string {
  if (end === 'worked') {
    return workedWords[reason]
  }

  if (end === 'nothing') {
    return idleWords[reason]
  }

  return end === 'hit' ? 'punished' : 'lost the stock'
}
