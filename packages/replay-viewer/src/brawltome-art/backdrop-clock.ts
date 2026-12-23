// when the game shows which frame of the art it animates over a level's background. it plays 24 frames a second of
// match time from the moment the level is loaded, whatever happens in the match, so the step alone says which

// 24 frames a second in ticks of 16 ms, kept as whole numbers so that no frame turns a tick late
const FRAMES = 48
const PER_TICKS = 125

export const TICK_MS = 16

export type BackdropRound = {
  frameCount: number
  startFrame: number
  // how many rounds it plays before it is gone; 0 for as long as the match lasts
  plays: number
}

const framesIn = (ticks: number) => Math.floor((ticks * FRAMES) / PER_TICKS)

const ticksTo = (frames: number) => Math.ceil((frames * PER_TICKS) / FRAMES)

// backdropFrameAt is the frame shown at a step, counted in ticks from the match's step 0, when the game has ticked
// once. a round that passes its last frame starts over at the first and loses what it was past it, so every round
// takes a whole number of ticks
export function backdropFrameAt(tick: number, { frameCount, startFrame, plays }: BackdropRound): number | undefined {
  const sinceStart = Math.max(0, Math.floor(tick))
  const roundTicks = ticksTo(frameCount)

  // the first tick puts one that plays a number of times at its first frame, wherever it was to start
  if (plays > 0) {
    return sinceStart < plays * roundTicks ? framesIn(sinceStart % roundTicks) : undefined
  }

  const ticks = sinceStart + 1
  const firstTurn = ticksTo(frameCount - startFrame)

  return ticks < firstTurn ? startFrame + framesIn(ticks) : framesIn((ticks - firstTurn) % roundTicks)
}
