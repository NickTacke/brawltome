import type { Playback } from '../hooks/use-playback'
import type { OverlayName, Overlays } from '../overlays'
import { OVERLAY_LABELS } from '../overlays'
import { BarMenu } from './BarMenu'
import { Choices } from './Choices'
import type { CameraMode } from './Controls'
import { ViewIcon } from './icons'
import { SpeedChoices } from './SpeedMenu'

type ViewMenuProps = {
  overlayNames: OverlayName[]
  playback: Playback
  camera: CameraMode
  onCameraChange: (camera: CameraMode) => void
  overlays: Overlays
  onOverlaysChange: (overlays: Overlays) => void
}

const cameras: Array<{ value: CameraMode; label: string }> = [
  { value: 'game', label: 'Game' },
  { value: 'stage', label: 'Whole stage' },
]

function OverlaySwitches({
  overlayNames,
  overlays,
  onOverlaysChange,
}: Pick<ViewMenuProps, 'overlayNames' | 'overlays' | 'onOverlaysChange'>) {
  return (
    <div className="btv-switches" role="group" aria-label="Show">
      {overlayNames.map((name) => (
        <label key={name} className="btv-toggle">
          {OVERLAY_LABELS[name]}
          <input
            type="checkbox"
            role="switch"
            aria-checked={overlays[name]}
            checked={overlays[name]}
            onChange={(event) => onOverlaysChange({ ...overlays, [name]: event.currentTarget.checked })}
          />
        </label>
      ))}
    </div>
  )
}

// the camera, the speed on a narrow viewer, and what is drawn over the match, behind one button
export function ViewMenu(props: ViewMenuProps) {
  return (
    <BarMenu name="View" face={<ViewIcon />} className="btv-view">
      <div className="btv-menu-row">
        <span aria-hidden="true">Camera</span>
        <Choices label="Camera" options={cameras} chosen={props.camera} onChoose={props.onCameraChange} />
      </div>
      <div className="btv-menu-row btv-view-speed">
        <span aria-hidden="true">Speed</span>
        <SpeedChoices playback={props.playback} />
      </div>
      <OverlaySwitches {...props} />
    </BarMenu>
  )
}
