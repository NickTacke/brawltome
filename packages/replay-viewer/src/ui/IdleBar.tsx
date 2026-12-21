import { formatDuration } from './format'
import { PlayIcon } from './icons'

// the control bar before the match can play: the same row as the real one, its controls not yet live
export function IdleBar({ durationMs }: { durationMs: number | null }) {
  const total = durationMs === null ? '–:––' : formatDuration(durationMs)

  return (
    <div className="btv-controls" aria-disabled="true">
      <button type="button" className="btv-button btv-icon-button btv-play" aria-label="Play" disabled>
        <PlayIcon />
      </button>
      <span className="btv-time">
        0:00<span className="btv-time-total"> / {total}</span>
      </span>
      <div className="btv-track btv-track-idle">
        <div className="btv-track-rail" />
      </div>
      <div className="btv-bar-end">
        <button type="button" className="btv-button" disabled>
          View
        </button>
      </div>
    </div>
  )
}
