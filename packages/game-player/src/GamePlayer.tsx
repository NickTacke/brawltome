import type { SyntheticEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { inputName } from './combo/names'
import { Inputs } from './ui/Inputs'
import { Invitation } from './ui/Invitation'
import { listenWhilePlaying } from './ui/listen-while-playing'
import { PlayMark } from './ui/PlayMark'
import type { GamePlayerProps } from './ui/props'
import { scoreText, statusText, trueText } from './ui/status-text'
import { PLAYER_CSS } from './ui/styles'
import { useEarlyClick } from './ui/use-early-click'
import { usePlayer } from './ui/use-player'
import { canPlay } from './ui/visitor'

// both in one file, as they share the page's one game
export { GameLoop } from './GameLoop'

export function GamePlayer(props: GamePlayerProps) {
  const { recorded, state, loadedPercent, verdict, isVerdictOld, score, ...own } = usePlayer(props)
  const { settings, canvasRef, inputsRef, playerRef, latestSettings } = own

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

  // what was asked for. what is in the picture can still be the one before
  const hasTries = props.combo !== undefined || props.exercise !== undefined
  const inputs = recorded?.inputs ?? []
  const buttons = recorded && 'buttons' in recorded ? recorded.buttons : undefined
  const trueAt = recorded && 'trueAt' in recorded ? recorded.trueAt : []
  const aside = props.aside ?? (score.tries > 0 ? scoreText(score) : trueText(trueAt))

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
        <canvas ref={canvasRef} style={props.poster ? { backgroundImage: `url(${props.poster})` } : undefined} />
        <PlayMark isActive={isActive} percent={loadedPercent} />
      </button>
      <figcaption className="btg-caption">
        {hasTries && <Inputs listRef={inputsRef} inputs={inputs} buttons={buttons} keys={settings.keys} />}
        {hasTries && <span className="btg-aside">{aside}</span>}
        <span className="btg-verdict" role="status" data-kind={verdict?.kind} data-old={isVerdictOld}>
          {verdict?.text ?? statusText(state, hasTries)}
          {state === 'watching' && hasTries && <Invitation />}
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
