import { formatDuration } from './format'
import { PlayIcon } from './icons'

// the control bar before the match can play: the same row as the real one, nothing in it live yet. the time shows
// only while the replay is on its way, as one that failed has no length to wait for
export function IdleBar({ durationMs, isOnItsWay }: { durationMs: number | null; isOnItsWay: boolean }) {
  const total = durationMs === null ? '–:––' : formatDuration(durationMs)

  return (
    <div className="btv-controls" aria-disabled="true">
      <button type="button" className="btv-button btv-icon-button btv-play" aria-label="Play" disabled>
        <PlayIcon />
      </button>
      {isOnItsWay ? (
        <span className="btv-time">
          0:00<span className="btv-time-total"> / {total}</span>
        </span>
      ) : null}
      <div className="btv-track btv-track-idle">
        <div className="btv-track-rail" />
      </div>
    </div>
  )
}
