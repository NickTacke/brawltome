import type { CSSProperties, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import type { Verdict } from './combo/attempt'
import type { Combo } from './combo/combo'
import type { StringSoFar } from './combo/string-counter'
import type { Opponent } from './game/opponent'
import type { Keys } from './input/buttons'
import { DEFAULT_KEYS } from './input/buttons'
import type { Player, PlayerState } from './player/player'
import { createPlayer } from './player/player'
import { Inputs } from './ui/Inputs'
import { statusText, trueText } from './ui/status-text'
import { PLAYER_CSS } from './ui/styles'
import { useLatest } from './use-latest'

export type GamePlayerProps = {
  // the address of the game's files, one for each patch
  gameUrl: string
  // the combo to show and try. without one it is free play
  combo?: string
  keys?: Keys
  // the game's "Prioritize neutral over side": up, side and light is a neutral light
  isNeutralFirst?: boolean
  // 1 is the game's own speed
  speed?: number
  // these three are for free play; a combo has its own. weapon is one the game's files have
  weapon?: string
  damage?: number
  opponent?: Opponent
  // every hit of the player's, with the string it is part of
  onString?: (string: StringSoFar) => void
  // how a try at the combo went
  onVerdict?: (verdict: Verdict) => void
  onError?: (error: Error) => void
  className?: string
  style?: CSSProperties
  // a page's own controls for the player. a click on them keeps the game going, and one elsewhere stops it
  children?: ReactNode
}

const noScore = { tries: 0, landed: 0 }

// a phone has no keys to play with, so there it is only to watch
const canPlay = () => !matchMedia('(pointer: coarse)').matches

function lightInput(inputs: HTMLElement | null, pressed: number): void {
  inputs?.querySelectorAll('.btg-input').forEach((input, index) => {
    input.toggleAttribute('data-on', index === pressed)
  })
}

// escape or a click elsewhere gives the keys back to the page. r starts over, unless it is one of the player's own keys
function listenWhilePlaying(root: HTMLElement | null, player: Player, keysNow: () => Keys): () => void {
  const onKey = (event: KeyboardEvent) => {
    if (event.code === 'Escape') {
      player.leave()
    }

    const isStartOver = event.code === 'KeyR' && !event.repeat && !event.metaKey && !event.ctrlKey

    if (isStartOver && !Object.values(keysNow()).includes(event.code)) {
      player.startOver()
    }
  }

  const onPointer = (event: PointerEvent) => {
    if (event.target instanceof Node && !root?.contains(event.target)) {
      player.leave()
    }
  }

  // a control that was clicked would light up as focused at the next key, which is for the game
  const onClick = (event: MouseEvent) => {
    const { activeElement } = document
    const isByPointer = event.detail > 0

    if (isByPointer && activeElement instanceof HTMLElement && root?.contains(activeElement)) {
      activeElement.blur()
    }
  }

  window.addEventListener('keydown', onKey)
  window.addEventListener('pointerdown', onPointer)
  window.addEventListener('click', onClick)

  return () => {
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('pointerdown', onPointer)
    window.removeEventListener('click', onClick)
  }
}

export function GamePlayer(props: GamePlayerProps) {
  const { gameUrl, combo: comboId, keys = DEFAULT_KEYS, weapon = 'Sword', damage = 0, opponent = 'stands' } = props
  const rootRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const inputsRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<Player | null>(null)
  const [combo, setCombo] = useState<Combo | null>(null)
  const [state, setState] = useState<PlayerState>('watching')
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [score, setScore] = useState(noScore)
  const latest = useLatest(props)
  const isActive = state === 'loading' || state === 'playing'

  const settingsRef = useLatest({
    keys,
    isNeutralFirst: props.isNeutralFirst ?? true,
    speed: props.speed ?? 1,
    weapon,
    damage,
    opponent,
  })

  useEffect(() => {
    if (!canvasRef.current) {
      return
    }

    const player = createPlayer(canvasRef.current, {
      gameUrl,
      comboId,
      settings: () => settingsRef.current,
      events: {
        onState: setState,
        onCombo: setCombo,
        // without a render of the page each frame
        onPress: (index) => lightInput(inputsRef.current, index),
        onString: (string) => latest.current.onString?.(string),
        onError: (error) => latest.current.onError?.(error),
        onVerdict: (said) => {
          setVerdict(said)

          if (said) {
            setScore(({ tries, landed }) => ({ tries: tries + 1, landed: landed + (said.kind === 'landed' ? 1 : 0) }))
            latest.current.onVerdict?.(said)
          }
        },
      },
    })

    playerRef.current = player

    return () => {
      player.stop()
      playerRef.current = null
      setCombo(null)
      setState('watching')
      setScore(noScore)
    }
  }, [gameUrl, comboId, latest, settingsRef])

  useEffect(() => {
    playerRef.current?.applySettings().catch((error: unknown) => {
      latest.current.onError?.(error instanceof Error ? error : new Error(String(error)))
    })
  }, [weapon, damage, opponent, latest])

  useEffect(() => {
    if (!isActive || !playerRef.current) {
      return undefined
    }

    return listenWhilePlaying(rootRef.current, playerRef.current, () => settingsRef.current.keys)
  }, [isActive, settingsRef])

  const inputs = combo?.inputs ?? []
  const label = inputs.length > 0 ? `Play ${inputs.join(', ')}` : 'Play'

  return (
    <figure
      ref={rootRef}
      className={props.className ? `btg ${props.className}` : 'btg'}
      style={props.style}
      data-state={state}
    >
      <style>{PLAYER_CSS}</style>
      <button
        type="button"
        className="btg-picture"
        aria-label={label}
        onClick={(event) => {
          // the keys are for the game now, and space would press the button
          event.currentTarget.blur()

          if (canPlay()) {
            playerRef.current?.play()
          }
        }}
      >
        <canvas ref={canvasRef} />
        <span className="btg-verdict" role="status" data-kind={verdict?.kind}>
          {verdict?.text}
        </span>
      </button>
      <figcaption className="btg-caption">
        {comboId !== undefined && <Inputs listRef={inputsRef} inputs={inputs} keys={keys} />}
        <span className="btg-note" role="status">
          {statusText(state, score)}
        </span>
        <span className="btg-note">{trueText(combo?.trueAt ?? [])}</span>
      </figcaption>
      {props.children}
    </figure>
  )
}
