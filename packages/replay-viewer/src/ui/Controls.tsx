import type { ArtAdapter, Match, OverlayName, Overlays } from '@brawltome/match-drawing'
import { OVERLAY_NAMES } from '@brawltome/match-drawing'
import { timeAt } from '@brawltome/replay-core'
import type { Fullscreen } from '../hooks/use-fullscreen'
import type { Playback } from '../hooks/use-playback'
import type { Knockout } from '../knockouts'
import type { Stretch } from '../video/stretch'
import type { SavedVideo } from '../video/use-saved-video'
import { formatDuration } from './format'
import { FullscreenIcon, PauseIcon, PlayIcon } from './icons'
import type { SeekTrack } from './PageTrack'
import { PageTrack } from './PageTrack'
import type { ReplayFile } from './SaveMenu'
import { SaveLine, SaveMenu } from './SaveMenu'
import { SpeedMenu } from './SpeedMenu'
import type { StageNoteContent } from './StageNote'
import { BarNote } from './StageNote'
import type { TrackMarkers } from './Track'
import { Track } from './Track'
import { TrackStretch } from './TrackStretch'
import type { PageOverlay } from './ViewMenu'
import { ViewMenu } from './ViewMenu'

// game: the game's own camera, as a player saw the match. stage: the whole level at once
export type CameraMode = 'game' | 'stage'

// an overlay for a field the timeline doesn't carry has nothing to show, so it isn't offered; nor are the sidekicks for
// art that can't draw them
export function availableOverlays(match: Match, art?: ArtAdapter): OverlayName[] {
  const has: Record<OverlayName, boolean> = {
    hud: true,
    names: true,
    knockouts: match.has.knockouts,
    shake: match.has.shakes,
    sidekicks: match.has.sidekicks && art?.drawSidekick !== undefined,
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
  // the match's own art; none while it is still drawn, or when it never will be
  art: ArtAdapter | undefined
  playback: Playback
  knockouts: Knockout[]
  marked: TrackMarkers
  fullscreen: Fullscreen
  camera: CameraMode
  onCameraChange: (camera: CameraMode) => void
  overlays: Overlays
  onOverlaysChange: (overlays: Overlays) => void
  pageOverlay: PageOverlay | undefined
  // the viewer's own, none, or the page's in its place
  track: SeekTrack
  // none where the browser can't make a video, or before the match's art is there
  video?: SavedVideo
  replayFile?: ReplayFile
  // what isn't there yet, said beside the time
  note?: StageNoteContent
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

// the clip or match being saved, over the seek line. an end that is moved shows the match there
function PickedStretch({ match, playback, video }: Pick<ControlsProps, 'match' | 'playback' | 'video'>) {
  if (!video || video.state.status === 'idle') {
    return null
  }

  const onMove = (wanted: Stretch, end: keyof Stretch) => {
    const moved = video.move(wanted)

    if (moved) {
      playback.seek(moved[end])
    }
  }

  return <TrackStretch timeline={match.timeline} state={video.state} onMove={onMove} />
}

export function Controls(props: ControlsProps) {
  const { playback, video } = props
  // a clip or a video takes the place of what the bar says about the art, as there is room for one
  const saving = video && video.state.status !== 'idle' ? video.state : undefined
  const videos = video ? { timeline: props.match.timeline, step: playback.step, video } : undefined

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
      {props.note && !saving ? <BarNote {...props.note} /> : null}
      {props.track === true ? (
        <div className="btv-seek">
          <Track match={props.match} playback={playback} knockouts={props.knockouts} marked={props.marked} />
          <PickedStretch {...props} />
        </div>
      ) : (
        <PageTrack track={props.track} />
      )}
      {video && saving ? <SaveLine timeline={props.match.timeline} video={video} state={saving} /> : null}
      <div className="btv-bar-end">
        <SpeedMenu playback={playback} />
        <ViewMenu
          overlayNames={availableOverlays(props.match, props.art)}
          playback={playback}
          camera={props.camera}
          onCameraChange={props.onCameraChange}
          overlays={props.overlays}
          onOverlaysChange={props.onOverlaysChange}
          pageOverlay={props.pageOverlay}
        />
        {saving ? null : <SaveMenu videos={videos} file={props.replayFile} />}
        <FullscreenButton fullscreen={props.fullscreen} />
      </div>
    </div>
  )
}
