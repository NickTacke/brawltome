import { timeAt } from '@brawltome/replay-core'
import type { Playback } from '../hooks/use-playback'
import { speedOptions } from '../hooks/use-playback'
import type { Match } from '../match'
import type { OverlayName, Overlays } from '../overlays'
import { OVERLAY_LABELS, OVERLAY_NAMES } from '../overlays'

export type CameraMode = 'follow' | 'stage'

// m:ss.cc from the match's first step
export function formatClock(ms: number): string {
  const centiseconds = Math.max(0, Math.floor(ms / 10))
  const minutes = Math.floor(centiseconds / 6000)
  const seconds = Math.floor(centiseconds / 100) % 60
  const fraction = centiseconds % 100

  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(fraction).padStart(2, '0')}`
}

// an overlay for a field the timeline doesn't carry has nothing to show, so it isn't offered
export function availableOverlays(match: Match): OverlayName[] {
  const has: Record<OverlayName, boolean> = {
    hud: true,
    inputs: true,
    trail: true,
    path: true,
    hitboxes: match.has.hitboxes,
    hurtboxes: match.has.hurtboxes,
    launches: match.has.launches,
    stun: match.has.stun || match.has.launches,
  }

  return OVERLAY_NAMES.filter((name) => has[name])
}

type ControlsProps = {
  match: Match
  playback: Playback
  camera: CameraMode
  onCameraChange: (camera: CameraMode) => void
  overlays: Overlays
  onOverlaysChange: (overlays: Overlays) => void
}

function Transport({ match, playback }: Pick<ControlsProps, 'match' | 'playback'>) {
  const { timeline } = match
  const now = formatClock(timeAt(timeline, playback.step))
  const total = formatClock(timeAt(timeline, timeline.endStep))

  return (
    <>
      <button type="button" className="btv-button" onClick={() => playback.stepBy(-1)} aria-label="Step back">
        −1
      </button>
      <button type="button" className="btv-button btv-play" onClick={playback.toggle}>
        {playback.playing ? 'Pause' : 'Play'}
      </button>
      <button type="button" className="btv-button" onClick={() => playback.stepBy(1)} aria-label="Step forward">
        +1
      </button>
      <input
        className="btv-scrub"
        type="range"
        min={timeline.startStep}
        max={timeline.endStep}
        step={1}
        value={playback.step}
        aria-label="Seek"
        aria-valuetext={now}
        onChange={(event) => playback.seek(Number(event.currentTarget.value))}
      />
      <span className="btv-time">
        {now} / {total}
      </span>
    </>
  )
}

function SpeedSelect({ playback }: Pick<ControlsProps, 'playback'>) {
  return (
    <select
      className="btv-select"
      value={playback.speed}
      aria-label="Speed"
      onChange={(event) => playback.setSpeed(Number(event.currentTarget.value))}
    >
      {speedOptions(playback.speed).map((speed) => (
        <option key={speed} value={speed}>
          {speed}x
        </option>
      ))}
    </select>
  )
}

function OverlayToggles({
  match,
  overlays,
  onOverlaysChange,
}: Omit<ControlsProps, 'playback' | 'camera' | 'onCameraChange'>) {
  return (
    <div className="btv-toggles">
      {availableOverlays(match).map((name) => (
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
  )
}

function CameraSelect({ camera, onCameraChange }: Pick<ControlsProps, 'camera' | 'onCameraChange'>) {
  return (
    <select
      className="btv-select"
      value={camera}
      aria-label="Camera"
      onChange={(event) => onCameraChange(event.currentTarget.value === 'stage' ? 'stage' : 'follow')}
    >
      <option value="follow">Follow</option>
      <option value="stage">Whole stage</option>
    </select>
  )
}

export function Controls(props: ControlsProps) {
  return (
    <div className="btv-controls">
      <Transport match={props.match} playback={props.playback} />
      <SpeedSelect playback={props.playback} />
      <CameraSelect camera={props.camera} onCameraChange={props.onCameraChange} />
      <OverlayToggles match={props.match} overlays={props.overlays} onOverlaysChange={props.onOverlaysChange} />
    </div>
  )
}
