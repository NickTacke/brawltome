export type PlayToOptions = {
  // the step to play from; the shown step when left out
  from?: number
  // how much match time before the step plays slowed, so the eye is there when it lands. no slowing when left out
  slowMs?: number
}

// arrived: playback stopped on the step. interrupted: a seek, a pause or another playTo came first
export type PlayToResult = 'arrived' | 'interrupted'

// the last slowMs play at this share of the chosen speed
export const SLOW_SHARE = 0.3

// a step the clock plays to and stops on
export type Target = { step: number; slowSteps: number; settle: (result: PlayToResult) => void }

// rateTowards is the share of the speed the clock runs at: slowed over the last stretch before a target
export function rateTowards(target: Target | null, step: number): number {
  if (!target) {
    return 1
  }

  const stepsLeft = target.step - step

  return stepsLeft > 0 && stepsLeft <= target.slowSteps ? SLOW_SHARE : 1
}

// whether a frame that moves the clock to `next` reaches the target, which it then stops on exactly
export function reachesTarget(target: Target | null, next: number): target is Target {
  return target !== null && next >= target.step
}
