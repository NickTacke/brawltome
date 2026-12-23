import type { Playback } from '../hooks/use-playback'
import { prefersStill } from '../motion'
import type { OverlayName, Overlays } from '../overlays'
import { OVERLAY_LABELS } from '../overlays'
import { BarMenu } from './BarMenu'
import { Choices } from './Choices'
import type { CameraMode } from './Controls'
import { CheckIcon, ViewIcon } from './icons'
import { SpeedChoices } from './SpeedMenu'

// what the page draws over the match itself, with a switch of its own
export type PageOverlay = { label: string; isOn: boolean; onChange: (isOn: boolean) => void }

type ViewMenuProps = {
  overlayNames: OverlayName[]
  playback: Playback
  camera: CameraMode
  onCameraChange: (camera: CameraMode) => void
  overlays: Overlays
  onOverlaysChange: (overlays: Overlays) => void
  pageOverlay: PageOverlay | undefined
}

const cameras: Array<{ value: CameraMode; label: string }> = [
  { value: 'game', label: 'Game' },
  { value: 'stage', label: 'Whole stage' },
]

function Toggle({ label, isOn, onChange }: PageOverlay) {
  return (
    <label className="btv-toggle">
      <input type="checkbox" checked={isOn} onChange={(event) => onChange(event.currentTarget.checked)} />
      <span>{label}</span>
      <CheckIcon />
    </label>
  )
}

function OverlayToggles({
  overlayNames,
  overlays,
  onOverlaysChange,
  pageOverlay,
}: Pick<ViewMenuProps, 'overlayNames' | 'overlays' | 'onOverlaysChange' | 'pageOverlay'>) {
  // the screen never shakes for someone who asked for less motion, so they have nothing to switch
  const switchable = overlayNames.filter((name) => name !== 'shake' || !prefersStill())

  return (
    <div className="btv-toggles" role="group" aria-label="Show">
      {switchable.map((name) => (
        <Toggle
          key={name}
          label={OVERLAY_LABELS[name]}
          isOn={overlays[name]}
          onChange={(isOn) => onOverlaysChange({ ...overlays, [name]: isOn })}
        />
      ))}
      {pageOverlay ? <Toggle {...pageOverlay} /> : null}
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
      <OverlayToggles {...props} />
    </BarMenu>
  )
}
