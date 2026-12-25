// a combo's recording on the screen, over and over
import type { GameArt } from '../picture/game-art'
import type { Recording } from './recording'
import type { Screen } from './screen'

export type Filmed = { recording: Recording; art: GameArt }

// onLit gets the input that is being pressed
export function createReel(screen: Screen, onLit: (inputs: readonly number[]) => void) {
  let isReady = false
  let isHeld = false
  let startedAt: number | null = null

  const rewind = () => {
    startedAt = isReady && !isHeld ? performance.now() : null
    screen.cut()
  }

  return {
    // it stands still until everything it shows is in
    start: () => {
      isReady = true
      rewind()
    },
    // stands still at its start, where the game begins too
    hold: () => {
      isHeld = true
      rewind()
    },
    goOn: () => {
      isHeld = false
      rewind()
    },
    show: ({ recording, art }: Filmed, nowMs: number) => {
      const elapsedMs = startedAt === null ? 0 : nowMs - startedAt

      if (recording.isOver(elapsedMs)) {
        startedAt = nowMs
        screen.cut()
      }

      screen.show(recording.at(elapsedMs), art.art, nowMs)

      const pressed = startedAt === null ? -1 : recording.pressAt(elapsedMs)

      onLit(pressed === -1 ? [] : [pressed])
    },
  }
}

export type Reel = ReturnType<typeof createReel>
