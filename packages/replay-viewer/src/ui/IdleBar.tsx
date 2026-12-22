import { formatDuration } from './format'
import { PlayIcon } from './icons'
import { BarNote } from './StageNote'

type IdleBarProps = {
  durationMs: number | null
  isOnItsWay: boolean
  hasTrack: boolean
  // what the viewer waits for, held back for a wait that is usually over at once
  note?: string
}

// the control bar before the match can play: the same row as the real one, nothing in it live yet. a replay that
// never plays keeps the row's room and shows nothing in it, as a play button there has nothing to play
export function IdleBar({ durationMs, isOnItsWay, hasTrack, note }: IdleBarProps) {
  if (!isOnItsWay) {
    return <div className="btv-controls" />
  }

  const total = durationMs === null ? '–:––' : formatDuration(durationMs)

  return (
    <div className="btv-controls" aria-disabled="true">
      <button type="button" className="btv-button btv-icon-button btv-play" aria-label="Play" disabled>
        <PlayIcon />
      </button>
      <span className="btv-time">
        0:00<span className="btv-time-total"> / {total}</span>
      </span>
      {note ? <BarNote copy={note} isLate /> : null}
      {hasTrack ? (
        <div className="btv-track btv-track-idle">
          <div className="btv-track-rail" />
        </div>
      ) : null}
    </div>
  )
}
