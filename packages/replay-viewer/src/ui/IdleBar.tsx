import { formatDuration } from './format'
import { PlayIcon } from './icons'
import type { SeekTrack } from './PageTrack'
import { PageTrack } from './PageTrack'
import type { ReplayFile } from './SaveMenu'
import { SaveMenu } from './SaveMenu'
import { BarNote } from './StageNote'

type IdleBarProps = {
  durationMs: number | null
  isOnItsWay: boolean
  track: SeekTrack
  // what the viewer waits for, held back for a wait that is usually over at once
  note?: string
  // the one thing that is there before the match is
  replayFile?: ReplayFile
}

// the control bar before the match can play: the same row as the real one, with only the replay file live. a replay that
// never plays keeps the row's room and shows nothing in it, as a play button there has nothing to play
export function IdleBar({ durationMs, isOnItsWay, track, note, replayFile }: IdleBarProps) {
  if (!isOnItsWay) {
    return <div className="btv-controls" />
  }

  const total = durationMs === null ? '–:––' : formatDuration(durationMs)

  return (
    <div className="btv-controls" aria-disabled={!replayFile}>
      <button type="button" className="btv-button btv-icon-button btv-play" aria-label="Play" disabled>
        <PlayIcon />
      </button>
      <span className="btv-time">
        0:00<span className="btv-time-total"> / {total}</span>
      </span>
      {note ? <BarNote copy={note} isLate /> : null}
      {track === true ? (
        <div className="btv-track btv-track-idle">
          <div className="btv-track-rail" />
        </div>
      ) : (
        <PageTrack track={track} />
      )}
      {replayFile ? (
        <div className="btv-bar-end">
          <SaveMenu file={replayFile} />
        </div>
      ) : null}
    </div>
  )
}
