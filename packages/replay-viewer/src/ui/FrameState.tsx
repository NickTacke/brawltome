import type { CSSProperties } from 'react'
import type { PageColors } from '../slot-colors'
import type { FrameMessage } from '../source/frame-message'
import { Lineup } from './Lineup'
import { StageNote } from './StageNote'

// a replay that can't play yet, in the same frame the match plays in
type FrameStateProps = { message: FrameMessage; playerColors?: PageColors; onRetry: () => void }

function pictureOf(message: FrameMessage): CSSProperties | undefined {
  const url = message.match?.mapPictureUrl

  return url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined
}

// the map as the match will show it the next moment, so nothing on the stage changes but the players arriving
function PassingOverMap({ message, picture }: { message: FrameMessage; picture: CSSProperties }) {
  return (
    <div className="btv-state">
      <div className="btv-state-picture" style={picture} />
      <StageNote copy={message.copy} isLate />
    </div>
  )
}

export function FrameState({ message, playerColors, onRetry }: FrameStateProps) {
  const picture = pictureOf(message)

  if (picture && message.isPassing) {
    return <PassingOverMap message={message} picture={picture} />
  }

  return (
    <div className="btv-state">
      {picture ? <div className="btv-state-picture" data-dimmed="true" style={picture} /> : null}
      {message.match ? <Lineup match={message.match} playerColors={playerColors} /> : null}
      <div className="btv-state-line" role="status" data-late={message.isPassing ?? false}>
        {message.copy}
        {message.canRetry ? (
          <button type="button" className="btv-button btv-retry" onClick={onRetry}>
            Try again
          </button>
        ) : null}
      </div>
    </div>
  )
}
