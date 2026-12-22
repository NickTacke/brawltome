// one line about what isn't there yet: in the control bar beside the time, or on the stage's corner for a viewer
// without its bar
export type StageNoteContent = {
  copy: string
  // how much of the art has arrived, 0 to 1, when that is known
  loaded?: number
  onRetry?: () => void
}

// isLate holds the line back for a wait that is usually over before it could be read
type StageNoteProps = StageNoteContent & { isLate?: boolean }

export function StageNote({ copy, loaded, onRetry, isLate = false }: StageNoteProps) {
  return (
    <div className="btv-note" role="status" data-late={isLate}>
      <span>
        {copy}
        {/* hidden from a screen reader, which would read every number out as the art loads */}
        {loaded === undefined ? null : (
          <span className="btv-note-share" aria-hidden="true">
            {' '}
            {Math.round(loaded * 100)}%
          </span>
        )}
      </span>
      {onRetry ? (
        <button type="button" className="btv-button btv-raised" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  )
}

// the same line in the control bar, where no map can hide it
export function BarNote({ copy, loaded, onRetry, isLate = false }: StageNoteProps) {
  return (
    <span className="btv-bar-note" data-late={isLate}>
      <span className="btv-bar-note-copy" role="status">
        {copy}
        {loaded === undefined ? null : (
          <span className="btv-note-share" aria-hidden="true">
            {' '}
            {Math.round(loaded * 100)}%
          </span>
        )}
      </span>
      {onRetry ? (
        <button type="button" className="btv-button btv-raised" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </span>
  )
}
