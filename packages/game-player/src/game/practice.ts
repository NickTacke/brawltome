// two players in the game: the page's own player, and one that does as asked
import type { Game, Moment, Slot, Start, StringSoFar } from '@brawltome/game-core'
import { createStringCounter } from '@brawltome/game-core'
import type { Hold, Setup } from './messages'
import { createOpponent } from './opponent'

const slots = [1, 2] as const
const justHitSteps = 70

// the game grows its biggest table near the end of the saved match, which holds up ten steps at once. so it starts over
// before that, when nobody minds: while someone is out, or with nothing pressed for two seconds
const nearEndSteps = 1250
const quietSteps = 125

type PracticeGame = Pick<Game, 'about' | 'reset' | 'give' | 'hold' | 'step'>

const isOut = ({ players }: Moment, slot: Slot) => players[slot].status !== 'live'

const stepsSinceHit = ({ step, players }: Moment) => step - (players[2].lastHitAt ?? Number.NEGATIVE_INFINITY)

export function createPractice(game: PracticeGame, random?: () => number) {
  const counter = createStringCounter()
  const opponent = createOpponent(random)
  const lastStep = game.about.steps
  let start: Start = {}
  let opponentDoes: Setup['opponent'] = 'stands'
  let playedSteps = 0
  let quietFor = 0

  const reset = () => {
    counter.clear()
    playedSteps = 0
    quietFor = 0

    return game.reset(start)
  }

  let moment = reset()

  const isTimeToStartOver = () => {
    const isNearEnd = playedSteps > lastStep - nearEndSteps
    const isGoodMoment = quietFor > quietSteps || slots.some((slot) => isOut(moment, slot))

    return playedSteps > lastStep || (isNearEnd && isGoodMoment)
  }

  // the game brings a player back without their weapon and with no damage
  const giveBack = (before: Moment) => {
    for (const slot of slots) {
      if (isOut(before, slot) && !isOut(moment, slot)) {
        game.give(slot, start[slot] ?? {})
      }
    }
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
    // one step on with these buttons held. the string so far when it had a hit. throws soon after somebody's last stock
    step: (held: Hold): StringSoFar | undefined => {
      const before = moment
      const wasJustHit = stepsSinceHit(before) < justHitSteps

      game.hold(1, held.buttons, held)
      game.hold(2, opponent.held(opponentDoes, { step: playedSteps, wasJustHit }))
      moment = game.step()
      playedSteps++
      quietFor = held.buttons.length > 0 || wasJustHit ? 0 : quietFor + 1
      giveBack(before)

      if (!moment.players[2].isStunned) {
        opponent.turn()
      }

      const string = counter.read(moment)

      if (isTimeToStartOver()) {
        moment = reset()
      }

      return string
    },
  }
}

export type Practice = ReturnType<typeof createPractice>
