import { timeAt } from '@brawltome/replay-core'
import type { Fullscreen } from '../hooks/use-fullscreen'
import type { Playback } from '../hooks/use-playback'
import { speedOptions } from '../hooks/use-playback'
import type { Knockout } from '../knockouts'
import type { Match } from '../match'
import type { OverlayName, Overlays } from '../overlays'
import { OVERLAY_NAMES } from '../overlays'
import { formatDuration } from './format'
import { FullscreenIcon, PauseIcon, PlayIcon } from './icons'
import type { TrackMarkers } from './Track'
import { Track } from './Track'
import { ViewMenu } from './ViewMenu'

// game: the game's own camera, as a player saw the match. stage: the whole level at once
export type CameraMode = 'game' | 'stage'

// an overlay for a field the timeline doesn't carry has nothing to show, so it isn't offered
export function availableOverlays(match: Match): OverlayName[] {
  const has: Record<OverlayName, boolean> = {
    hud: true,
    inputs: match.has.inputs,
    trail: true,
    path: true,
    hitboxes: match.has.hitboxes,
    stage: match.has.stage,
    hurtboxes: match.has.hurtboxes,
    launches: match.has.launches,
    stun: match.has.stun || match.has.launches,
  }

  return OVERLAY_NAMES.filter((name) => has[name])
}

type ControlsProps = {
  match: Match
  playback: Playback
  knockouts: Knockout[]
  marked: TrackMarkers
  fullscreen: Fullscreen
  camera: CameraMode
  onCameraChange: (camera: CameraMode) => void
  overlays: Overlays
  onOverlaysChange: (overlays: Overlays) => void
  hasTrack: boolean
}

function Clock({ match, playback }: Pick<ControlsProps, 'match' | 'playback'>) {
  const now = formatDuration(timeAt(match.timeline, playback.step))
  const total = formatDuration(timeAt(match.timeline, match.timeline.endStep))

  return (
    <span className="btv-time">
      {now}
      <span className="btv-time-total"> / {total}</span>
    </span>
  )
}

function SpeedSelect({ playback }: Pick<ControlsProps, 'playback'>) {
  return (
    <select
      className="btv-select btv-speed"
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

function FullscreenButton({ fullscreen }: Pick<ControlsProps, 'fullscreen'>) {
  if (!fullscreen.isSupported) {
    return null
  }

  return (
    <button
      type="button"
      className="btv-button btv-icon-button"
      aria-label={fullscreen.isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
      onClick={fullscreen.toggle}
    >
      <FullscreenIcon isFullscreen={fullscreen.isFullscreen} />
    </button>
  )
}

export function Controls(props: ControlsProps) {
  const { playback } = props

  return (
    <div className="btv-controls">
      <button
        type="button"
        className="btv-button btv-icon-button btv-play"
        aria-label={playback.playing ? 'Pause' : 'Play'}
        onClick={playback.toggle}
      >
        {playback.playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <Clock match={props.match} playback={playback} />
      {props.hasTrack ? (
        <Track match={props.match} playback={playback} knockouts={props.knockouts} marked={props.marked} />
      ) : (
        <span className="btv-track-room" />
      )}
      <div className="btv-bar-end">
        <SpeedSelect playback={playback} />
        <ViewMenu
          overlayNames={availableOverlays(props.match)}
          playback={playback}
          camera={props.camera}
          onCameraChange={props.onCameraChange}
          overlays={props.overlays}
          onOverlaysChange={props.onOverlaysChange}
        />
        <FullscreenButton fullscreen={props.fullscreen} />
      </div>
    </div>
  )
}
