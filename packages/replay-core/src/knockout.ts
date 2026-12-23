// when a knocked out player is gone from the screen. no Node APIs
import { lastAt } from './steps.ts'

// from the step a player leaves the blast zone until the game counts the KO (Entity's `_-Y3P` 0x0076 in 11.00). its
// replays draw nothing of them meanwhile; the KO's burst comes at the end, and from there they ride the sidekick back
const KO_MS = 146

const wasInPlay = (status: string | undefined) => status === 'live' || status === 'held'

// isGoneAt says a player was knocked out and isn't on their way back yet. one out of stocks never is
export function isGoneAt(status: Array<[number, string]> | undefined, step: number, stepMs: number): boolean {
  if (!status) {
    return false
  }

  const index = lastAt(status, step)
  const now = status[index]

  if (!now || !wasInPlay(status[index - 1]?.[1])) {
    return false
  }

  const [koStep, name] = now

  return name === 'eliminated' || (name === 'ko' && (step - koStep) * stepMs < KO_MS)
}
