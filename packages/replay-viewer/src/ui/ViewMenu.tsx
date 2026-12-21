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

// closes on a click outside it or on Escape. focus inside the menu goes back to the View button, and that Escape is
// the menu's alone, so a dialog the viewer sits in stays open
function useDismiss(isOpen: boolean, menuRef: RefObject<HTMLElement | null>, close: () => void): void {
  useEffect(() => {
    const menu = menuRef.current

    if (!isOpen || !menu) {
      return
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.contains(event.target)) {
        close()
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return
      }

      close()

      if (menu.contains(document.activeElement)) {
        event.stopPropagation()
        menu.querySelector<HTMLButtonElement>('.btv-view-button')?.focus()
      }
    }

    window.addEventListener('pointerdown', onPointerDown)
    // capture, so it runs before a host dialog's own Escape handler
    window.addEventListener('keydown', onKeyDown, true)

    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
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

function CameraGroup({ camera, onCameraChange }: Pick<ViewMenuProps, 'camera' | 'onCameraChange'>) {
  return (
    <fieldset className="btv-view-group">
      <legend>Camera</legend>
      <div className="btv-choices">
        {cameras.map(({ mode, label }) => (
          <Choice key={mode} label={label} isChosen={camera === mode} onChoose={() => onCameraChange(mode)} />
        ))}
      </div>
    </fieldset>
  )
}

function SpeedGroup({ playback }: Pick<ViewMenuProps, 'playback'>) {
  return (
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
  )
}

function ShowGroup({ overlayNames, overlays, onOverlaysChange }: ViewMenuProps) {
  return (
    <fieldset className="btv-view-group">
      <legend>Show</legend>
      <div className="btv-view-toggles">
        {overlayNames.map((name) => (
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
        className="btv-button btv-view-button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={() => setOpen(!isOpen)}
      >
        View
      </button>
      {isOpen ? (
        <div id={panelId} className="btv-view-panel" role="group" aria-label="View">
          <CameraGroup camera={props.camera} onCameraChange={props.onCameraChange} />
          <SpeedGroup playback={props.playback} />
          <ShowGroup {...props} />
        </div>
      ) : null}
    </div>
  )
}
