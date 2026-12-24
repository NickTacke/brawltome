import type { Timeline } from '@brawltome/replay-core'
import type { Stretch } from '../video/stretch'
import { clipAt, megabytesOf, videoMsOf, wholeMatchOf } from '../video/stretch'
import type { SavedVideo } from '../video/use-saved-video'
import { BarMenu } from './BarMenu'
import { formatDuration } from './format'
import { VideoIcon } from './icons'
import { pressKeepingFocus } from './StageNote'

type SaveProps = { timeline: Timeline; video: SavedVideo }

const sizeOf = (videoMs: number) => `${Math.max(1, Math.round(megabytesOf(videoMs)))} MB`

type ChoiceProps = { label: string; timeline: Timeline; stretch: Stretch; onChoose: () => void }

function SaveChoice({ label, timeline, stretch, onChoose }: ChoiceProps) {
  const videoMs = videoMsOf(timeline, stretch)

  return (
    <button
      type="button"
      className="btv-choice btv-save-choice"
      onClick={(event) => pressKeepingFocus(event.currentTarget, onChoose)}
    >
      <span>{label}</span>
      <span className="btv-save-about">
        {formatDuration(videoMs)}, {sizeOf(videoMs)}
      </span>
    </button>
  )
}

export function SaveMenu({ timeline, video, step }: SaveProps & { step: number }) {
  const clip = clipAt(timeline, step)
  const whole = wholeMatchOf(timeline)

  return (
    <BarMenu name="Save video" face={<VideoIcon />} className="btv-save">
      {(done) => (
        <>
          <SaveChoice
            label="Clip"
            timeline={timeline}
            stretch={clip}
            onChoose={() => {
              video.pick(clip)
              done()
            }}
          />
          <SaveChoice
            label="Whole match"
            timeline={timeline}
            stretch={whole}
            onChoose={() => {
              video.save(whole)
              done()
            }}
          />
        </>
      )}
    </BarMenu>
  )
}

// what stands in the bar while a clip is picked or a video is made
export function SaveLine({ timeline, video }: SaveProps) {
  const { state } = video

  if (state.status === 'idle') {
    return null
  }

  const { status, stretch } = state
  const videoMs = videoMsOf(timeline, stretch)
  const about = `${(videoMs / 1000).toFixed(1)} s, ${sizeOf(videoMs)}`
  const copy = { picking: about, saving: 'Saving', failed: "Couldn't save the video" }[status]

  return (
    <span className="btv-bar-note btv-save-line" data-status={status}>
      <span className="btv-bar-note-copy" role={status === 'picking' ? undefined : 'status'}>
        {copy}
        {status === 'saving' ? (
          <span className="btv-note-share" aria-hidden="true">
            {` ${state.percent}%`}
          </span>
        ) : null}
      </span>
      {status === 'saving' ? null : (
        <button
          type="button"
          className="btv-button btv-raised"
          onClick={(event) => pressKeepingFocus(event.currentTarget, () => video.save(stretch))}
        >
          {status === 'failed' ? 'Try again' : 'Save'}
        </button>
      )}
      <button
        type="button"
        className="btv-button"
        onClick={(event) => pressKeepingFocus(event.currentTarget, video.cancel)}
      >
        Cancel
      </button>
    </span>
  )
}
