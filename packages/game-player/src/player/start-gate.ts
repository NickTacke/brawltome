// when a try at an exercise goes. the game plays its way to the start unseen, and a start in mid-air then stands still for
// a moment, so nobody has to catch themselves while they still look where they are
import type { Held } from '../game/messages'

export function createStartGate(stillMs: number) {
  let isThere = false
  let isOpen = false
  let opensAt = 0
  // nobody pressed anything the last time, so a start in mid-air waits for them
  let isWaiting = false

  return {
    // the game is on its way to the start
    close: (wasTouched: boolean) => {
      isThere = false
      isOpen = false
      isWaiting = stillMs > 0 && !wasTouched
    },
    arrive: (nowMs: number) => {
      isThere = true
      opensAt = nowMs + stillMs
    },
    // what is pressed before it is there waits
    isThere: () => isThere,
    // a new press opens it sooner. a direction still held from the try before does only when nothing else would
    pass: (nowMs: number, { buttons, tapped }: Held): boolean => {
      const isDue = isWaiting ? buttons.length > 0 : stillMs === 0 || nowMs >= opensAt

      isOpen ||= isDue || tapped.length > 0

      return isOpen
    },
  }
}
