import { useCallback, useEffect, useRef, useState } from 'react'
import type { Verdict } from '../combo/attempt'
import { DEFAULT_KEYS } from '../input/buttons'
import { gamesOnPage } from '../player/game-on-page'
import type { PlayerEvents, PlayerSettings } from '../player/player'
import { Player } from '../player/player'
import type { GamePlayerProps } from './props'
import { afterVerdict, nothingYet } from './shown'
import { useLatest } from './use-latest'
import { canPlay, mayPreload } from './visitor'

// the player its combo was changed on. somebody who played it goes on with the next combo
type PlayerBefore = { gameUrl: string; isWanted: boolean }

function settingsOf(props: GamePlayerProps): PlayerSettings {
  return {
    keys: props.keys ?? DEFAULT_KEYS,
    isNeutralFirst: props.isNeutralFirst ?? true,
    speed: props.speed ?? 1,
    weapon: props.weapon ?? 'Sword',
    damage: props.damage ?? 0,
    opponent: props.opponent ?? 'stands',
  }
}

function lightInputs(inputs: HTMLElement | null, lit: readonly number[]): void {
  inputs?.querySelectorAll('.btg-input').forEach((input, index) => {
    input.toggleAttribute('data-on', lit.includes(index))
  })
}

// the player of a canvas, and what it says
export function usePlayer(props: GamePlayerProps) {
  const { gameUrl, combo: comboId, exercise: exerciseId } = props
  const settings = settingsOf(props)
  const { weapon, damage, opponent } = settings
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const inputsRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<Player | null>(null)
  const beforeRef = useRef<PlayerBefore | null>(null)
  const [shown, setShown] = useState(nothingYet)
  const latest = useLatest(props)
  const latestSettings = useLatest(settings)

  const onVerdict = useCallback(
    (verdict: Verdict | null) => {
      setShown((before) => afterVerdict(before, verdict))

      if (verdict) {
        latest.current.onVerdict?.(verdict)
      }
    },
    [latest],
  )

  useEffect(() => {
    if (!canvasRef.current) {
      return
    }

    const events: PlayerEvents = {
      onState: (state) => setShown((before) => ({ ...before, state })),
      onLoaded: (loadedPercent) => setShown((before) => ({ ...before, loadedPercent })),
      onShown: (recorded) => setShown((before) => ({ ...before, recorded })),
      // without a render of the page each frame
      onLit: (lit) => lightInputs(inputsRef.current, lit),
      onString: (string) => latest.current.onString?.(string),
      onError: (error) => latest.current.onError?.(error),
      onVerdict,
      onNextTry: () => setShown((before) => ({ ...before, isVerdictOld: true })),
    }

    const page = gamesOnPage.join(gameUrl)
    const before = beforeRef.current

    const player = new Player(canvasRef.current, {
      page,
      comboId,
      exerciseId,
      isAfterAnother: before !== null,
      isPreloaded: () => latest.current.isPreloaded === true && mayPreload(),
      settings: () => latestSettings.current,
      events,
    })

    playerRef.current = player

    const goesOn = before?.isWanted === true && before.gameUrl === gameUrl
    const startsNow = latest.current.startsPlaying === true && canPlay()

    if (goesOn || startsNow) {
      player.play()
    }

    return () => {
      beforeRef.current = { gameUrl, isWanted: !player.isWatching() }
      player.stop()
      playerRef.current = null
      // the canvas keeps its picture until the next player has one, and the keys under it stay with it
      setShown(({ recorded }) => ({ ...nothingYet, recorded }))
    }
  }, [gameUrl, comboId, exerciseId, latest, latestSettings, onVerdict])

  useEffect(() => {
    playerRef.current?.applySettings()
  }, [weapon, damage, opponent])

  return { ...shown, canvasRef, inputsRef, playerRef, settings, latestSettings }
}
