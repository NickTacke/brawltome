import type { SyntheticEvent } from 'react'
import { useEffect, useState } from 'react'
import { Inputs } from './ui/Inputs'
import { Loading } from './ui/Loading'
import { listenWhilePlaying } from './ui/listen-while-playing'
import type { GamePlayerProps } from './ui/props'
import { statusText, trueText } from './ui/status-text'
import { PLAYER_CSS } from './ui/styles'
import { usePlayer } from './ui/use-player'
import { canPlay } from './ui/visitor'

export function GamePlayer(props: GamePlayerProps) {
  const {
    combo,
    state,
    loadedPercent,
    isYourTurn,
    verdict,
    score,
    settings,
    canvasRef,
    inputsRef,
    playerRef,
    latestSettings,
  } = usePlayer(props)

  // the clicks react says are inside, which a menu elsewhere in the page can be too
  const [ownEvents] = useState(() => new WeakSet<Event>())
  const addOwn = ({ nativeEvent }: SyntheticEvent) => ownEvents.add(nativeEvent)
  const isActive = state === 'loading' || state === 'playing'

  useEffect(() => {
    if (!isActive || !playerRef.current) {
      return undefined
    }

    return listenWhilePlaying({
      player: playerRef.current,
      keys: () => latestSettings.current.keys,
      isOwn: (event) => ownEvents.has(event),
    })
  }, [isActive, playerRef, latestSettings, ownEvents])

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
        type="button"
        className="btg-picture"
        aria-label={inputs.length > 0 ? `Play ${inputs.join(', ')}` : 'Play'}
        onClick={(event) => {
          // the keys are for the game now, and space would press the button
          event.currentTarget.blur()

          if (canPlay()) {
            playerRef.current?.play()
          }
        }}
      >
        <canvas ref={canvasRef} />
        <span className="btg-said btg-verdict" role="status" data-kind={verdict?.kind}>
          {verdict?.text}
        </span>
        <Loading percent={loadedPercent} />
        {isYourTurn && (
          <span className="btg-said btg-cue" aria-hidden="true">
            Your turn
          </span>
        )}
      </button>
      <figcaption className="btg-caption">
        {props.combo !== undefined && <Inputs listRef={inputsRef} inputs={inputs} keys={settings.keys} />}
        <span className="btg-note" role="status">
          {statusText(state, score)}
        </span>
        <span className="btg-note">{trueText(combo?.trueAt ?? [])}</span>
      </figcaption>
      {props.children}
    </figure>
  )
}
