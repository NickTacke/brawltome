import type { CSSProperties } from 'react'
import { useEffect, useRef } from 'react'
import { DEFAULT_KEYS } from './input/buttons'
import { gamesOnPage } from './player/game-on-page'
import { Player } from './player/player'
import { useLatest } from './ui/use-latest'
import { mayPreload } from './ui/visitor'

export type GameLoopProps = {
  gameUrl: string
  // one of the two
  combo?: string
  exercise?: string
  // loads the game's files too, for a page that is one click away from playing it
  isPreloaded?: boolean
  onError?: (error: Error) => void
  className?: string
  style?: CSSProperties
}

const watching = {
  keys: DEFAULT_KEYS,
  isNeutralFirst: true,
  speed: 1,
  weapon: 'Sword',
  damage: 0,
  opponent: 'stands',
} as const

const nothing = () => {}

// the recording alone, looping while it is in view. a page that has several shows no more than what they look like
export function GameLoop({ gameUrl, combo, exercise, className, style, ...latestProps }: GameLoopProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const latest = useLatest(latestProps)

  useEffect(() => {
    if (!canvasRef.current) {
      return undefined
    }

    const player = new Player(canvasRef.current, {
      page: gamesOnPage.join(gameUrl),
      comboId: combo,
      exerciseId: exercise,
      isAfterAnother: false,
      isPreloaded: () => latest.current.isPreloaded === true && mayPreload(),
      settings: () => watching,
      events: {
        onState: nothing,
        onLoaded: nothing,
        onShown: nothing,
        onLit: nothing,
        onVerdict: nothing,
        onNextTry: nothing,
        onString: nothing,
        onError: (error) => latest.current.onError?.(error),
      },
    })

    return () => player.stop()
  }, [gameUrl, combo, exercise, latest])

  return <canvas ref={canvasRef} className={className} style={style} />
}
