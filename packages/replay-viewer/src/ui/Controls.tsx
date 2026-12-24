import type { ArtAdapter, Match, OverlayName, Overlays } from '@brawltome/match-drawing'
import { OVERLAY_NAMES } from '@brawltome/match-drawing'
import { timeAt } from '@brawltome/replay-core'
import type { KeyboardEvent } from 'react'
import type { Fullscreen } from '../hooks/use-fullscreen'
import type { Playback } from '../hooks/use-playback'
import type { Knockout } from '../knockouts'
import type { FightMoment } from '../video/moments'
import { movedTo } from '../video/stretch'
import type { SavedVideo } from '../video/use-saved-video'
import { formatDuration } from './format'
import { FullscreenIcon, PauseIcon, PlayIcon } from './icons'
import type { SeekTrack } from './PageTrack'
import type { DrawMoment, ReplayFile } from './SaveMenu'
import { SaveLine, SaveMenu } from './SaveMenu'
import { SeekStrip } from './SeekStrip'
import { SpeedMenu } from './SpeedMenu'
import type { StageNoteContent } from './StageNote'
import { BarNote, pressKeepingFocus } from './StageNote'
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
  // the match's strings and KOs, for a clip to start from
  moments: FightMoment[]
  drawMoment: DrawMoment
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

type SeekProps = Pick<ControlsProps, 'match' | 'playback' | 'knockouts' | 'marked' | 'track' | 'video'>

// the seek line, with the clip or match being saved over it. while a clip is picked, a seek on the viewer's own line
// moves the clip there; a page's own line does as the page likes
function SeekLine({ match, playback, knockouts, marked, track, video }: SeekProps) {
  const { timeline } = match
  const state = video && video.state.status !== 'idle' ? video.state : undefined

  if (track === false) {
    return <span className="btv-track-room" />
  }

  const moveClipTo = (step: number) => {
    const moved = state?.status === 'picking' ? video?.move(movedTo(timeline, state.stretch, step)) : undefined

    return playback.seek(moved?.fromStep ?? step)
  }

  return (
    <SeekStrip isPages={track !== true} timeline={timeline} state={state}>
      {track === true ? (
        <Track match={match} playback={{ ...playback, seek: moveClipTo }} knockouts={knockouts} marked={marked} />
      ) : (
        track
      )}
      {video && state ? <TrackStretch timeline={timeline} state={state} video={video} playback={playback} /> : null}
    </SeekStrip>
  )
}

export function Controls(props: ControlsProps) {
  const { playback, video } = props
  // a clip or a video takes the place of what the bar says about the art, as there is room for one
  const saving = video && video.state.status !== 'idle' ? video.state : undefined
  const { moments, drawMoment } = props
  const { timeline } = props.match
  const videos = video ? { timeline, step: playback.step, video, moments, drawMoment } : undefined

  // the page never hears the key that ends the picking, so a dialog the viewer sits in stays open
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape' && (saving?.status === 'picking' || saving?.status === 'failed')) {
      event.stopPropagation()
      pressKeepingFocus(event.currentTarget, () => video?.cancel())
    }
  }

  return (
    <div role="group" className="btv-controls" onKeyDown={onKeyDown}>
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
      <SeekLine {...props} />
      {video && saving ? <SaveLine timeline={timeline} video={video} state={saving} /> : null}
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
