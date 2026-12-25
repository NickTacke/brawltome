import type { SyntheticEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { inputName } from './combo/names'
import { Inputs } from './ui/Inputs'
import { listenWhilePlaying } from './ui/listen-while-playing'
import { PlayMark } from './ui/PlayMark'
import type { GamePlayerProps } from './ui/props'
import { statusText, trueText } from './ui/status-text'
import { PLAYER_CSS } from './ui/styles'
import { useEarlyClick } from './ui/use-early-click'
import { usePlayer } from './ui/use-player'
import { canPlay } from './ui/visitor'

export function GamePlayer(props: GamePlayerProps) {
  const { combo, state, loadedPercent, verdict, score, settings, canvasRef, inputsRef, playerRef, latestSettings } =
    usePlayer(props)

  const pictureRef = useRef<HTMLButtonElement>(null)

  const play = () => {
    // the keys are for the game now, and space would press the button
    pictureRef.current?.blur()

    if (canPlay()) {
      playerRef.current?.play()
    } else {
      playerRef.current?.lookAgain()
    }
  }

  useEarlyClick(pictureRef, play)

  // the clicks react says are inside, which a menu elsewhere in the page can be too
  const [ownEvents] = useState(() => new WeakSet<Event>())
  const addOwn = ({ nativeEvent }: SyntheticEvent) => ownEvents.add(nativeEvent)
  const isActive = state === 'loading' || state === 'playing'

  useEffect(() => {
    if (!isActive) {
      return undefined
    }

    return listenWhilePlaying({
      player: () => playerRef.current,
      keys: () => latestSettings.current.keys,
      isOwn: (event) => ownEvents.has(event),
    })
  }, [isActive, playerRef, latestSettings, ownEvents])

  // the combo that was asked for. the one in the picture can still be the one before
  const hasCombo = props.combo !== undefined
  const inputs = combo?.inputs ?? []

  return (
    <figure
      className={props.className ? `btg ${props.className}` : 'btg'}
      style={props.style}
      data-state={state}
      onPointerDownCapture={addOwn}
      onClickCapture={addOwn}
    >
      <style>{PLAYER_CSS}</style>
      <button
        ref={pictureRef}
        type="button"
        className="btg-picture"
        aria-label={inputs.length > 0 ? `Play ${inputs.map(inputName).join(', ')}` : 'Play'}
        // safari only gives a clicked button the focus when it has one
        tabIndex={0}
        onClick={play}
      >
        <canvas ref={canvasRef} />
        <span className="btg-verdict" role="status" data-kind={verdict?.kind}>
          {verdict?.text}
        </span>
        <PlayMark isActive={isActive} percent={loadedPercent} />
      </button>
      <figcaption className="btg-caption">
        {hasCombo && <Inputs listRef={inputsRef} inputs={inputs} keys={settings.keys} />}
        {hasCombo && <span className="btg-true">{trueText(combo?.trueAt ?? [])}</span>}
        <span className="btg-note" role="status">
          {statusText(state, score, hasCombo)}
        </span>
        <span className="btg-heard" role="status">
          {state === 'loading' && 'Loading the game'}
          {state === 'playing' && 'Playing'}
        </span>
      </figcaption>
      {props.children}
    </figure>
  )
}
