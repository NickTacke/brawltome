import type { PageColors } from '../slot-colors'
import type { FrameMessage } from '../source/frame-message'
import { Lineup } from './Lineup'

// a replay that can't play yet, in the same frame the match plays in
type FrameStateProps = { message: FrameMessage; playerColors?: PageColors; onRetry: () => void }

export function FrameState({ message, playerColors, onRetry }: FrameStateProps) {
  return (
    <div className="btv-state">
      {message.match ? <Lineup match={message.match} playerColors={playerColors} /> : null}
      <div className="btv-state-line" role="status">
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
