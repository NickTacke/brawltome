// two players in the game: the page's own player, and one that does as asked
import type { Game, Moment, Start, StringSoFar } from '@brawltome/game-core'
import { createStringCounter } from '@brawltome/game-core'
import type { Held, Setup } from './messages'
import { createOpponent } from './opponent'

const afterKnockoutSteps = 40
const justHitSteps = 70

// the game grows its biggest table near the end of the saved match, which holds up ten steps at once. so it starts over
// before that, in a quiet moment when there is one
const quietBeforeEndSteps = 2700
const quietSteps = 90

type PracticeGame = Pick<Game, 'about' | 'reset' | 'hold' | 'step'>

const isOut = ({ players }: Moment) => players[1].status !== 'live' || players[2].status !== 'live'

const stepsSinceHit = ({ step, players }: Moment) => step - (players[2].lastHitAt ?? Number.NEGATIVE_INFINITY)

export function createPractice(game: PracticeGame, random?: () => number) {
  const counter = createStringCounter()
  const opponent = createOpponent(random)
  const lastStep = game.about.steps
  let start: Start = {}
  let opponentDoes: Setup['opponent'] = 'stands'
  let playedSteps = 0
  let startOverAt = Number.POSITIVE_INFINITY

  const reset = () => {
    counter.clear()
    playedSteps = 0
    startOverAt = Number.POSITIVE_INFINITY

    return game.reset(start)
  }

  let moment = reset()

  const isTimeToStartOver = ({ buttons }: Held) => {
    const isQuiet = buttons.length === 0 && stepsSinceHit(moment) > quietSteps
    const isNearEnd = playedSteps > lastStep - quietBeforeEndSteps

    return playedSteps > startOverAt || playedSteps > lastStep || (isNearEnd && isQuiet)
  }

  return {
    moment: () => moment,
    reset: () => {
      moment = reset()
    },
    change: ({ weapon, damage, opponent: next }: Setup) => {
      start = { 1: { weapon }, 2: { damage } }
      opponentDoes = next
      moment = reset()
    },
    // one step on with these buttons held. the string so far when it had a hit
    step: (held: Held): StringSoFar | undefined => {
      const wasJustHit = stepsSinceHit(moment) < justHitSteps

      game.hold(1, held.buttons, held)
      game.hold(2, opponent.held(opponentDoes, { step: playedSteps, wasJustHit }))
      moment = game.step()
      playedSteps++

      if (!moment.players[2].isStunned) {
        opponent.turn()
      }

      const string = counter.read(moment)

      if (isOut(moment) && startOverAt === Number.POSITIVE_INFINITY) {
        startOverAt = playedSteps + afterKnockoutSteps
      }

      if (isTimeToStartOver(held)) {
        moment = reset()
      }

      return string
    },
  }
}

export type Practice = ReturnType<typeof createPractice>
