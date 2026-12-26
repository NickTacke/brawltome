// how a try at a combo went, from what the game's thread reports. the game says what hit and whether it was true. the
// combo's windows say which press was off, also where the game's count calls a hit true that somebody could get out of
import type { GameEvent, Hit, Moment, StringSoFar } from '@brawltome/game-core'
import { isInput } from '@brawltome/game-core'
import { STRING_ENDS_AFTER_STEPS } from '@brawltome/game-core/internal'
import { moveNotation } from '@brawltome/replay-core'
import type { Pressed } from '../game/messages'
import type { Combo } from './combo'
import { inputName, startingName } from './names'
import type { Slip } from './timing'
import { firstSlip } from './timing'

// what happened since the moment before, which can be several steps ago
export type Happened = { strings: StringSoFar[]; events: GameEvent[]; presses: Pressed[] }
export type Verdict = { kind: 'landed' | 'late' | 'dropped'; text: string }

export type Tried = Pick<Combo, 'inputs' | 'moves' | 'windows'>

// a hit this soon after the stun is still true
const trueFreeSteps = 2
// further off than this the number says nothing
const mostStepsOff = 15

const isOwnHit = (event: GameEvent) => event.type === 'hit' && event.attacker === 1 && event.target === 2
const isOwnAttack = (event: GameEvent) => event.type === 'attack' && event.player === 1
const framesOf = (count: number) => `${count} ${count === 1 ? 'frame' : 'frames'}`

const isSameString = (one: StringSoFar, other: StringSoFar) => one.hits[0].at === other.hits[0].at

// what is still of the string the try is on. a hit after they were free for long starts another one, and the try is over
function untilNextString(string: StringSoFar | undefined, happened: Happened): Happened & { isOver: boolean } {
  const { strings, events } = happened
  const own = string ?? strings.at(0)
  const nextIndex = strings.findIndex((one) => own && !isSameString(one, own))

  if (nextIndex === -1) {
    return { ...happened, isOver: false }
  }

  const nextAt = strings[nextIndex].hits[0].at

  return {
    ...happened,
    strings: strings.slice(0, nextIndex),
    events: events.filter(({ step }) => step < nextAt),
    isOver: true,
  }
}

function slipText(slip: Slip): string {
  if (slip.kind === 'missing') {
    return `No ${inputName(slip.input)}`
  }

  const { kind, input, steps } = slip

  return steps > mostStepsOff
    ? `${startingName(input)} too ${kind}`
    : `${startingName(input)} ${framesOf(steps)} ${kind}`
}

export function createAttempt({ inputs, moves, windows }: Tried) {
  const knownInputs = inputs.filter(isInput)
  const canJudgePresses = windows !== undefined && knownInputs.length === inputs.length
  let string: StringSoFar | undefined
  let stunnedAt = 0
  let presses: Pressed[] = []
  let attacks: GameEvent[] = []
  // what came out since the last hit, as a move that hit is known by its hit
  let triedMoves: string[] = []
  let isSettled = false

  const slipIn = ([opener]: Hit[]): Slip | undefined => {
    if (!windows || !canJudgePresses) {
      return undefined
    }

    const attack = attacks.findLast(({ step }) => step <= opener.at)

    return firstSlip(knownInputs, windows, presses, { at: attack?.step ?? opener.at, hitAt: opener.lastAt })
  }

  // of a move that was due and didn't hit
  const missText = (move: string): string => {
    const wrongMove = triedMoves.includes(move) ? undefined : triedMoves.at(0)

    if (canJudgePresses) {
      return wrongMove ? `${startingName(wrongMove)}, not ${inputName(move)}` : `${startingName(move)} missed`
    }

    return triedMoves.at(-1) === move ? `${startingName(move)} missed` : `No ${inputName(move)}`
  }

  // once what hit says the try is over
  const settle = (hits: Hit[], wrongIndex: number): Verdict => {
    const isWhole = wrongIndex === -1 && hits.length === moves.length
    const free = hits.slice(1).find(({ isTrue }) => !isTrue)
    const slip = slipIn(hits)

    if (slip) {
      return { kind: isWhole && slip.kind !== 'missing' ? 'late' : 'dropped', text: slipText(slip) }
    }

    if (wrongIndex !== -1) {
      const text = `${startingName(hits[wrongIndex].move)}, not ${inputName(moves[wrongIndex])}`

      return { kind: 'dropped', text }
    }

    if (!isWhole) {
      return { kind: 'dropped', text: missText(moves[hits.length]) }
    }

    if (free) {
      return { kind: 'late', text: `${startingName(free.move)} ${framesOf(free.freeSteps - trueFreeSteps)} late` }
    }

    return { kind: 'landed', text: 'Landed' }
  }

  const judge = (isOver: boolean): Verdict | undefined => {
    if (!string) {
      return undefined
    }

    const hits = string.hits.slice(0, moves.length)
    const wrongIndex = hits.findIndex((hit, index) => hit.move !== moves[index])

    if (wrongIndex === 0) {
      return { kind: 'dropped', text: `Starts with ${inputName(moves[0])}` }
    }

    return wrongIndex !== -1 || hits.length === moves.length || isOver ? settle(hits, wrongIndex) : undefined
  }

  const add = ({ strings, events, presses: added }: Happened) => {
    const sinceHit = events.slice(events.findLastIndex(isOwnHit) + 1).filter(isOwnAttack)
    const tried = sinceHit.map((event) => moveNotation(event.move ?? ''))

    presses = [...presses, ...added]
    attacks = [...attacks, ...events.filter(isOwnAttack)]
    triedMoves = strings.length > 0 ? tried : [...triedMoves, ...tried]
    string = strings.at(-1) ?? string
  }

  return {
    clear: () => {
      string = undefined
      presses = []
      attacks = []
      triedMoves = []
      isSettled = false
    },
    // the verdict, once: on the step it is settled
    read: ({ step, players }: Moment, happened: Happened): Verdict | undefined => {
      if (isSettled || moves.length === 0) {
        return undefined
      }

      const { isOver, ...own } = untilNextString(string, happened)

      add(own)

      if (own.strings.length > 0 || players[2].isStunned) {
        stunnedAt = step
      }

      const verdict = judge(isOver || step - stunnedAt > STRING_ENDS_AFTER_STEPS + 1)

      isSettled = verdict !== undefined

      return verdict
    },
  }
}
