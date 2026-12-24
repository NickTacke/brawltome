// two players in the game: the page's own player, and one that does as asked
import type { Button, Game, Moment, PlayerStart, Slot, StringSoFar } from '@brawltome/game-core'
import { createStringCounter, STRING_ENDS_AFTER_STEPS } from '@brawltome/game-core'
import { isAnyoneOut } from './is-anyone-out'
import type { Hold, Setup } from './messages'
import { createOpponent } from './opponent'
import { wayBack } from './way-back'

const justHitSteps = 70

// near the end of the saved match the game grows its biggest table in one step, and most of that memory is in no
// download. so it starts over before that, when nobody minds if it can: while someone is out, or with both standing
// there for two seconds
const lastSteps = 1000
const nearLastSteps = 2200
const quietSteps = 125
// 28 steps after somebody's last stock the game ends the match and writes its replay, which takes seconds. so it starts
// over just before, with the knockout seen
const overSteps = 20
// how long nobody attacks before the damage goes back to what was asked for
const pauseSteps = 125

type PracticeGame = Pick<Game, 'about' | 'reset' | 'give' | 'hold' | 'step'>

const isAnyoneInAir = ({ players }: Moment) => players[1].isInAir || players[2].isInAir

const stepsSinceHit = ({ step, players }: Moment) => step - (players[2].lastHitAt ?? Number.NEGATIVE_INFINITY)

type Both = Record<Slot, PlayerStart>

// the game tells of a damage in two decimals
const startOf = ({ weapon, damage }: Setup): Both => ({ 1: { weapon }, 2: { damage: Number(damage.toFixed(2)) } })

export function createPractice(game: PracticeGame, random?: () => number) {
  const counter = createStringCounter()
  const opponent = createOpponent(random)
  const lastStep = game.about.steps - lastSteps
  const nearLastStep = game.about.steps - nearLastSteps
  let start: Both = { 1: {}, 2: {} }
  let opponentDoes: Setup['opponent'] = 'stands'
  let playedSteps = 0
  let quietFor = 0
  // how long somebody has been without stocks
  let overFor = 0
  // how long the opponent could have done something
  let freeFor = 0
  // how long the player has left them alone
  let pausedFor = 0

  const reset = () => {
    counter.clear()
    playedSteps = 0
    quietFor = 0
    overFor = 0
    freeFor = 0
    pausedFor = 0

    return game.reset(start)
  }

  let moment = reset()
  const home = moment.players[2]

  const isTimeToStartOver = () => {
    const isNearEnd = playedSteps > nearLastStep
    const isGoodMoment = quietFor > quietSteps || isAnyoneOut(moment)

    return overFor > overSteps || playedSteps > lastStep || (isNearEnd && isGoodMoment)
  }

  const isStringOver = () => freeFor > STRING_ENDS_AFTER_STEPS

  const opponentHolds = (): Button[] => {
    const them = moment.players[2]

    if (isStringOver() && them.isInAir) {
      return wayBack(them, home, playedSteps)
    }

    return opponent.held(opponentDoes, { step: playedSteps, wasJustHit: stepsSinceHit(moment) < justHitSteps })
  }

  const count = ({ buttons }: Hold) => {
    const { status, isStunned } = moment.players[2]
    const isFree = status === 'live' && !isStunned && stepsSinceHit(moment) > 0
    const isAttacking = moment.events.some(({ type, player }) => type === 'attack' && player === 1)
    const isQuiet = buttons.length === 0 && !isAnyoneInAir(moment)

    playedSteps++
    freeFor = isFree ? freeFor + 1 : 0
    pausedFor = isFree && !isAttacking ? pausedFor + 1 : 0
    quietFor = isQuiet ? quietFor + 1 : 0
    overFor = moment.isOver ? overFor + 1 : 0
  }

  const hasRespawned = (before: Moment, slot: Slot) => !before.players[slot].isInPlay && moment.players[slot].isInPlay

  // the game brings a player back without their weapon and with no damage. after a pause the opponent is as they were
  // asked for too
  const giveBack = (before: Moment) => {
    const isOtherDamage = moment.players[2].damage !== start[2].damage

    if (hasRespawned(before, 1)) {
      game.give(1, start[1])
    }

    if (isOtherDamage && (hasRespawned(before, 2) || pausedFor > pauseSteps)) {
      game.give(2, start[2])
    }
  }

  return {
    moment: () => moment,
    reset: () => {
      moment = reset()
    },
    begin: (setup: Setup) => {
      start = startOf(setup)
      opponentDoes = setup.opponent
      moment = reset()
    },
    // goes on where they are. the damage comes with the next pause, and a weapon only with the next start
    change: (setup: Setup) => {
      start = startOf(setup)
      opponentDoes = setup.opponent
    },
    // one step on with these buttons held. the string so far when it had a hit
    step: (held: Hold): StringSoFar | undefined => {
      const before = moment

      game.hold(1, held.buttons, held)
      game.hold(2, opponentHolds())
      moment = game.step()
      count(held)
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
