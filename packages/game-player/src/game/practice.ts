// two players in the saved game: the page's own player, and one that does as asked
import type { StringSoFar } from '../combo/string-counter'
import { createStringCounter } from '../combo/string-counter'
import type { Look } from './look'
import { lastOf } from './look'
import type { Setup } from './messages'
import { createOpponent } from './opponent'
import type { StartedGame } from './started-game'

// what the saved game starts with
const savedWeapon = 'Sword'
const afterKnockoutSteps = 40
const justHitSteps = 70

// the saved match lasts three minutes and the game grows its biggest table near the end, which holds up ten steps at
// once. so it starts over before that, in a quiet moment when there is one
const quietAfterSteps = 6000
const quietSteps = 90
const lastStep = 8700

type PracticeGame = Pick<StartedGame, 'restore' | 'hold' | 'setDamage' | 'setWeapon' | 'step'>

const isOut = (look: Look) => ['1', '2'].some((slot) => lastOf(look.state[slot]?.status) !== 'live')

const stepsSinceHit = (look: Look) => look.endStep - (lastOf(look.state['2']?.lastHit) ?? Number.NEGATIVE_INFINITY)

export function createPractice(game: PracticeGame, random?: () => number) {
  const counter = createStringCounter()
  const opponent = createOpponent(random)
  let setup: Setup = { weapon: savedWeapon, damage: 0, opponent: 'stands' }
  let playedSteps = 0
  let startOverAt = Number.POSITIVE_INFINITY

  const reset = () => {
    game.restore()
    counter.clear()
    playedSteps = 0
    startOverAt = Number.POSITIVE_INFINITY

    if (setup.weapon !== savedWeapon) {
      game.setWeapon(1, setup.weapon)
    }

    if (setup.damage > 0) {
      game.setDamage(2, setup.damage)
    }

    return game.step()
  }

  let look = reset()

  const isTimeToStartOver = (held: number) => {
    const isQuiet = held === 0 && stepsSinceHit(look) > quietSteps

    return playedSteps > startOverAt || playedSteps > lastStep || (playedSteps > quietAfterSteps && isQuiet)
  }

  return {
    look: () => look,
    reset: () => {
      look = reset()
    },
    change: (next: Setup) => {
      setup = next
      look = reset()
    },
    // one step on with these buttons held. the string so far when it had a hit
    step: (held: number): StringSoFar | undefined => {
      const wasJustHit = stepsSinceHit(look) < justHitSteps

      game.hold(1, held)
      game.hold(2, opponent.held(setup.opponent, { step: playedSteps, wasJustHit }))
      look = game.step()
      playedSteps++

      if (!lastOf(look.state['2']?.hitstun)) {
        opponent.turn()
      }

      const string = counter.read(look)

      if (isOut(look) && startOverAt === Number.POSITIVE_INFINITY) {
        startOverAt = playedSteps + afterKnockoutSteps
      }

      if (isTimeToStartOver(held)) {
        look = reset()
      }

      return string
    },
  }
}

export type Practice = ReturnType<typeof createPractice>
