import { formatClock } from './format'

// the control bar before the match can play: the same size as the real one, its buttons not yet live
export function IdleBar({ durationMs }: { durationMs: number | null }) {
  const total = durationMs === null ? '–:––' : formatClock(durationMs)

  return (
    <div className="btv-controls" aria-disabled="true">
      <button type="button" className="btv-button btv-play" disabled>
        Play
      </button>
      <div className="btv-scrub btv-scrub-idle" />
      <span className="btv-time">0:00.00 / {total}</span>
    </div>
  )
}
