// when a knocked out player is gone from the screen. no Node APIs
import { lastAt } from './steps.ts'

// the sidekick carries the player back in from here, 146 ms after the KO or some more. the game's replays draw nothing
// of them before that, whatever animation they are still in
const CARRY = 'RespawnCarry'

const wasInPlay = (status: string | undefined) => status === 'live' || status === 'held'

// isGoneAt says a player was knocked out and isn't on their way back yet. one out of stocks never is
export function isGoneAt(
  status: Array<[number, string]> | undefined,
  step: number,
  animation: string | undefined,
): boolean {
  if (!status) {
    return false
  }

  const index = lastAt(status, step)
  const name = status[index]?.[1]

  if (!wasInPlay(status[index - 1]?.[1])) {
    return false
  }

  return name === 'eliminated' || (name === 'ko' && animation !== CARRY)
}
