import type { RefObject } from 'react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { Playback } from '../hooks/use-playback'
import { speedOptions } from '../hooks/use-playback'
import type { OverlayName, Overlays } from '../overlays'
import { OVERLAY_LABELS } from '../overlays'
import type { CameraMode } from './Controls'

type ViewMenuProps = {
  overlayNames: OverlayName[]
  playback: Playback
  camera: CameraMode
  onCameraChange: (camera: CameraMode) => void
  overlays: Overlays
  onOverlaysChange: (overlays: Overlays) => void
}

const cameras: Array<{ mode: CameraMode; label: string }> = [
  { mode: 'game', label: 'Game' },
  { mode: 'stage', label: 'Whole stage' },
]

// closes on a click outside it or on Escape, as a menu does
function useDismiss(isOpen: boolean, menuRef: RefObject<HTMLElement | null>, close: () => void): void {
  useEffect(() => {
    if (!isOpen) {
      return
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        close()
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close()
      }
    }

    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen, menuRef, close])
}

function Choice(props: { label: string; isChosen: boolean; onChoose: () => void }) {
  return (
    <button type="button" className="btv-choice" aria-pressed={props.isChosen} onClick={props.onChoose}>
      {props.label}
    </button>
  )
}

function ViewPanel(props: ViewMenuProps & { id: string }) {
  const { playback, overlays, onOverlaysChange } = props

  return (
    <div id={props.id} className="btv-view-panel" role="group" aria-label="View">
      <fieldset className="btv-view-group">
        <legend>Camera</legend>
        <div className="btv-choices">
          {cameras.map(({ mode, label }) => (
            <Choice
              key={mode}
              label={label}
              isChosen={props.camera === mode}
              onChoose={() => props.onCameraChange(mode)}
            />
          ))}
        </div>
      </fieldset>
      <fieldset className="btv-view-group btv-view-speed">
        <legend>Speed</legend>
        <div className="btv-choices">
          {speedOptions(playback.speed).map((speed) => (
            <Choice
              key={speed}
              label={`${speed}x`}
              isChosen={playback.speed === speed}
              onChoose={() => playback.setSpeed(speed)}
            />
          ))}
        </div>
      </fieldset>
      <fieldset className="btv-view-group">
        <legend>Show</legend>
        <div className="btv-view-toggles">
          {props.overlayNames.map((name) => (
            <label key={name} className="btv-toggle">
              <input
                type="checkbox"
                checked={overlays[name]}
                onChange={(event) => onOverlaysChange({ ...overlays, [name]: event.currentTarget.checked })}
              />
              {OVERLAY_LABELS[name]}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  )
}

// the camera, the speed on a narrow viewer, and what is drawn over the match, behind one button
export function ViewMenu(props: ViewMenuProps) {
  const [isOpen, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const panelId = useId()

  const close = useCallback(() => setOpen(false), [])

  useDismiss(isOpen, menuRef, close)

  return (
    <div ref={menuRef} className="btv-view">
      <button
        type="button"
        className="btv-button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setOpen(!isOpen)}
      >
        View
      </button>
      {isOpen ? <ViewPanel {...props} id={panelId} /> : null}
    </div>
  )
}
