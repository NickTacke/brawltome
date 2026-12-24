// how a try at a combo went, from the strings the game's thread reports
import type { GameEvent, Hit, Moment, StringSoFar } from '@brawltome/game-core'
import { STRING_ENDS_AFTER_STEPS } from '@brawltome/game-core'
import { moveNotation } from '@brawltome/replay-core'

// what happened since the moment before, which can be several steps ago
export type Happened = { strings: StringSoFar[]; events: GameEvent[] }
export type Verdict = { kind: 'landed' | 'late' | 'dropped'; text: string }

const isOwnHit = (event: GameEvent) => event.type === 'hit' && event.attacker === 1 && event.target === 2
const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const framesOf = (count: number) => `${count} ${count === 1 ? 'frame' : 'frames'}`

function whole(hits: Hit[]): Verdict {
  const free = hits.slice(1).find((hit) => !hit.isTrue)

  return free
    ? { kind: 'late', text: `Hit, but they were free for ${framesOf(free.freeSteps)}` }
    : { kind: 'landed', text: 'Landed' }
}

function wrongMove(moves: string[], hits: Hit[], index: number): Verdict {
  const text = index === 0 ? `Starts with ${moves[0]}` : `${capitalized(hits[index].move)}, not ${moves[index]}`

  return { kind: 'dropped', text }
}

export function createAttempt(moves: string[]) {
  let string: StringSoFar | undefined
  let stunnedAt = 0
  let lastTried = ''
  let isSettled = false

  const judge = (isOver: boolean): Verdict | undefined => {
    if (!string) {
      return undefined
    }

    const hits = string.hits.slice(0, moves.length)
    const wrongIndex = hits.findIndex((hit, index) => hit.move !== moves[index])

    if (wrongIndex !== -1) {
      return wrongMove(moves, hits, wrongIndex)
    }

    if (hits.length === moves.length) {
      return whole(hits)
    }

    if (!isOver) {
      return undefined
    }

    const next = moves[hits.length]

    return { kind: 'dropped', text: lastTried === next ? `${capitalized(next)} missed` : `No ${next}` }
  }

  return {
    clear: () => {
      string = undefined
      lastTried = ''
      isSettled = false
    },
    // the verdict, once: on the step it is settled
    read: ({ step, players }: Moment, { strings, events }: Happened): Verdict | undefined => {
      if (isSettled || moves.length === 0) {
        return undefined
      }

      // a move that hit is known by its hit, so what counts as tried is what came after it
      const sinceHit = events.slice(events.findLastIndex(isOwnHit) + 1)
      const attack = sinceHit.findLast((event) => event.type === 'attack' && event.player === 1)

      string = strings.at(-1) ?? string

      if (strings.length > 0) {
        lastTried = ''
      }

      if (attack) {
        lastTried = moveNotation(attack.move ?? '')
      }

      if (strings.length > 0 || players[2].isStunned) {
        stunnedAt = step
      }

      const verdict = judge(step - stunnedAt > STRING_ENDS_AFTER_STEPS + 1)

      isSettled = verdict !== undefined

      return verdict
    },
  }
}
