// finds when a combo's presses may fall and at which damages it is true, and records it once
import type { Game, Look } from '../../src'
import { play } from '../../src'
import type { ComboFile, Proof } from './combo-file'
import { pressesOf, writtenPressesOf } from './pressing'
import { landingTimings, safestFirst } from './timings'
import type { Tried } from './trying'
import { tryOnce, whoGetsOut } from './trying'
import type { Wanted } from './wanted'
import { windowsOf } from './windows'

export type Say = (text: string) => void

export const DAMAGES = Array.from({ length: 16 }, (_, index) => index * 10)

// how long a recording goes on after the last hit, and how long the last move could take for it
const stepsAfterHit = 32
const mostStepsAfterPress = 120

const holds = (game: Game, tried: Tried, at: number[]) => whoGetsOut(game, tried, at) === undefined
const isHit = (look: Look) => look.events.some(({ type, attacker }) => type === 'hit' && attacker === 1)

export function looksOf(game: Game, { weapon, damage, inputs }: Tried, at: number[]): Look[] {
  const start = { 1: { weapon }, 2: { damage } }
  const script = { start, presses: pressesOf(inputs, at), steps: Math.max(...at) + mostStepsAfterPress }
  const looks = [game.reset(start), ...play(game, script)].map(({ look }) => look)

  return looks.slice(0, looks.findLastIndex(isHit) + 1 + stepsAfterHit)
}

// a timing that holds at this damage, one that is known from others if it does
function proofAt(game: Game, tried: Tried, known: number[][]): Proof | undefined {
  const holdsHere = (at: number[]) => holds(game, tried, at)
  const at = known.find(holdsHere) ?? safestFirst(landingTimings(game, tried)).find(holdsHere)

  return at && { damage: tried.damage, at }
}

export function recordCombo(game: Game, wanted: Wanted, say: Say): ComboFile {
  const landing = landingTimings(game, wanted)

  say(`lands at ${landing.length} timings at ${wanted.damage}%`)

  const holding = landing.filter((at) => holds(game, wanted, at))

  if (holding.length === 0) {
    throw new Error(`${wanted.id}: no timing holds against everyone at ${wanted.damage}%`)
  }

  say(`${holding.length} of them hold against everyone`)

  const openerHitAt = tryOnce(game, wanted, holding[0]).hits[0].lastAt
  const fromHit = (at: number[]) => at.slice(1).map((step) => step - openerHitAt)
  const windows = windowsOf(holding.map(fromHit))
  const [at] = safestFirst(holding)
  const provenAt: Proof[] = []

  for (const damage of DAMAGES) {
    // what holds moves along with the damage
    const last = provenAt.at(-1)?.at ?? at
    const proof = proofAt(game, { ...wanted, damage }, [at, last])

    say(`${damage}%: ${proof ? `true, pressed at ${proof.at.join(', ')}` : 'never true'}`)
    provenAt.push(...(proof ? [proof] : []))
  }

  return {
    ...wanted,
    trueAt: provenAt.map(({ damage }) => damage),
    provenAt,
    presses: writtenPressesOf(wanted.inputs, at),
    windows,
    openerHitAt,
    looks: looksOf(game, wanted, at),
  }
}
