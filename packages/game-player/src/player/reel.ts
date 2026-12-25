// a combo's recording on the screen, over and over
import type { GameArt } from '../picture/game-art'
import type { Recording } from './recording'
import type { Screen } from './screen'

export type Filmed = { recording: Recording; art: GameArt }

// onLit gets the input that is being pressed
export function createReel(screen: Screen, onLit: (inputs: readonly number[]) => void) {
  let isReady = false
  let isHeld = false
  // how far into the recording it is, at the game's own speed
  let playedMs = 0
  // the picture before, or null at the start
  let beforeMs: number | null = null

  const rewind = () => {
    playedMs = 0
    beforeMs = null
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
    show: ({ recording, art }: Filmed, nowMs: number, speed: number) => {
      const isRunning = isReady && !isHeld

      if (isRunning) {
        playedMs += beforeMs === null ? 0 : (nowMs - beforeMs) * speed
        beforeMs = nowMs
      }

      if (recording.isOver(playedMs)) {
        playedMs = 0
        screen.cut()
      }

      screen.show(recording.at(playedMs), art.art, nowMs)

      const pressed = isRunning ? recording.pressAt(playedMs) : -1

      onLit(pressed === -1 ? [] : [pressed])
    },
  }
}

export type Reel = ReturnType<typeof createReel>
