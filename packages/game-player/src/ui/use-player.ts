import { useCallback, useEffect, useRef, useState } from 'react'
import type { Verdict } from '../combo/attempt'
import type { Combo } from '../combo/combo'
import { DEFAULT_KEYS } from '../input/buttons'
import { gamesOnPage } from '../player/game-on-page'
import type { PlayerEvents, PlayerSettings, PlayerState } from '../player/player'
import { Player } from '../player/player'
import type { GamePlayerProps } from './props'
import type { Score } from './status-text'
import { useLatest } from './use-latest'
import { mayPreload } from './visitor'

type Shown = {
  combo: Combo | null
  state: PlayerState
  loadedPercent: number
  verdict: Verdict | null
  score: Score
}

const nothingYet: Shown = {
  combo: null,
  state: 'watching',
  loadedPercent: 0,
  verdict: null,
  score: { tries: 0, landed: 0 },
}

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

function scoreAfter({ tries, landed }: Score, verdict: Verdict): Score {
  return { tries: tries + 1, landed: landed + (verdict.kind === 'landed' ? 1 : 0) }
}

function lightInput(inputs: HTMLElement | null, pressed: number): void {
  inputs?.querySelectorAll('.btg-input').forEach((input, index) => {
    input.toggleAttribute('data-on', index === pressed)
  })
}

// the player of a canvas, and what it says
export function usePlayer(props: GamePlayerProps) {
  const { gameUrl, combo: comboId } = props
  const settings = settingsOf(props)
  const { weapon, damage, opponent } = settings
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const inputsRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<Player | null>(null)
  const [shown, setShown] = useState(nothingYet)
  const latest = useLatest(props)
  const latestSettings = useLatest(settings)

  const onVerdict = useCallback(
    (verdict: Verdict | null) => {
      setShown((before) => ({ ...before, verdict, score: verdict ? scoreAfter(before.score, verdict) : before.score }))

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
      onCombo: (combo) => setShown((before) => ({ ...before, combo })),
      // without a render of the page each frame
      onPress: (index) => lightInput(inputsRef.current, index),
      onString: (string) => latest.current.onString?.(string),
      onError: (error) => latest.current.onError?.(error),
      onVerdict,
    }

    const page = gamesOnPage.join(gameUrl)

    const player = new Player(canvasRef.current, {
      page,
      comboId,
      isPreloaded: () => latest.current.isPreloaded === true && mayPreload(),
      settings: () => latestSettings.current,
      events,
    })

    playerRef.current = player

    return () => {
      player.stop()
      playerRef.current = null
      setShown(nothingYet)
    }
  }, [gameUrl, comboId, latest, latestSettings, onVerdict])

  useEffect(() => {
    playerRef.current?.applySettings()
  }, [weapon, damage, opponent])

  return { ...shown, canvasRef, inputsRef, playerRef, settings, latestSettings }
}
