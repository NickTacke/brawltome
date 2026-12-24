// a combo's recording on the screen, over and over
import type { GameArt } from '../picture/game-art'
import type { Recording } from './recording'
import type { Screen } from './screen'

export type Filmed = { recording: Recording; art: GameArt }

// onPress says which input is being pressed, or -1
export function createReel(screen: Screen, onPress: (index: number) => void) {
  // it stands still until everything it shows is in
  let startedAt: number | null = null

  return {
    start: () => {
      startedAt = performance.now()
    },
    rewind: () => {
      startedAt = startedAt === null ? null : performance.now()
      screen.cut()
    },
    show: ({ recording, art }: Filmed, nowMs: number) => {
      const elapsedMs = startedAt === null ? 0 : nowMs - startedAt

      if (recording.isOver(elapsedMs)) {
        startedAt = nowMs
        screen.cut()
      }

      screen.show(recording.at(elapsedMs), art.art, nowMs)
      onPress(startedAt === null ? -1 : recording.pressAt(elapsedMs))
    },
  }
}

export type Reel = ReturnType<typeof createReel>
