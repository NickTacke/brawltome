export const STEP_MS = 16

// a few steps late are caught up on; more, as after another tab, are not
const mostOwedSteps = 4
const pauseMs = 250

// how many steps of the game are due at each picture, whatever the screen's rate
export function createPace() {
  let owedSteps = 0
  let beforeMs = 0

  return {
    due: (atMs: number, speed: number): number => {
      // the first picture after a pause has nothing to catch up on
      if (atMs - beforeMs > pauseMs) {
        beforeMs = atMs - STEP_MS
      }

      owedSteps = Math.min(owedSteps + ((atMs - beforeMs) * speed) / STEP_MS, mostOwedSteps)
      beforeMs = atMs

      const due = Math.floor(owedSteps)

      owedSteps -= due

      return due
    },
    owed: () => owedSteps,
    clear: () => {
      owedSteps = 0
    },
  }
}
