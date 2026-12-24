import type { PageColors } from '@brawltome/replay-drawing'
import type { CSSProperties } from 'react'
import type { FrameMessage } from '../source/frame-message'
import { Lineup } from './Lineup'
import { retryKeepingFocus } from './StageNote'

// a replay that can't play yet, in the same frame the match plays in: its map with who plays standing on it
type FrameStateProps = {
  message: FrameMessage
  playerColors?: PageColors
  onRetry: () => void
  // the control bar says what a replay on its way waits for, so the stage needn't
  hasBar: boolean
  // told when Try again took the keyboard's focus with it and nothing in the frame could take it
  onFocusLost?: (viewer: Element) => void
}

function pictureOf(message: FrameMessage): CSSProperties | undefined {
  const url = message.match?.mapPictureUrl

  return url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined
}

export function FrameState({ message, playerColors, onRetry, hasBar, onFocusLost }: FrameStateProps) {
  const picture = pictureOf(message)
  const isPassing = message.isPassing ?? false
  // the map as the match will show it the next moment, so nothing changes but the players taking their places
  const isDimmed = !isPassing

  return (
    <div className="btv-state">
      {picture ? <div className="btv-state-picture" data-dimmed={isDimmed} style={picture} /> : null}
      {message.match ? <Lineup match={message.match} playerColors={playerColors} /> : null}
      {isPassing && hasBar ? null : (
        <div className="btv-state-line" role="status" data-late={isPassing}>
          {message.copy}
          {message.canRetry ? (
            <button
              type="button"
              className="btv-button btv-raised"
              onClick={(event) => retryKeepingFocus(event.currentTarget, onRetry, onFocusLost)}
            >
              Try again
            </button>
          ) : null}
        </div>
      )}
    </div>
  )
}
