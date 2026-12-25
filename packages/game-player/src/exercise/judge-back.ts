// back on the stage before a knockout
import { moveNotation } from '@brawltome/replay-core'
import type { Judge } from './judge'
import { done, eventOf, missed } from './judge'

const airJumps = 2
// the ground of small brawlhaven, the only stage the game's files have
const stage = { left: 540, right: 2240 }

export function judgeBack(): Judge {
  let jumpsUsed = 0
  let hasUsedRec = false

  const fallText = () => {
    if (jumpsUsed < airJumps) {
      return 'Fell with a jump left'
    }

    return hasUsedRec ? 'Fell' : 'Fell without using Rec'
  }

  return (moment) => {
    const { isInAir, isInPlay, airJumpsUsed, x } = moment.players[1]

    if (eventOf(moment, 'ko', 1) || !isInPlay) {
      return missed(fallText())
    }

    jumpsUsed = airJumpsUsed
    hasUsedRec ||= moveNotation(eventOf(moment, 'attack', 1)?.move ?? '') === 'rec'

    return !isInAir && x > stage.left && x < stage.right ? done('Back') : undefined
  }
}
