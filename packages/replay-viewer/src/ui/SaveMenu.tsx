import type { Timeline } from '@brawltome/replay-core'
import type { RefObject } from 'react'
import { useLayoutEffect, useRef } from 'react'
import type { Stretch } from '../video/stretch'
import { clipAt, megabytesOf, videoMsOf, wholeMatchOf } from '../video/stretch'
import type { SavedVideo, SaveState } from '../video/use-saved-video'
import { BarMenu } from './BarMenu'
import { formatDuration } from './format'
import { pressKeepingFocus } from './StageNote'

// the match's own .replay file, on the page's server
export type ReplayFile = { href: string; fileName: string }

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

type MenuPartProps = { done: () => void }

function VideoChoices({ timeline, video, step, done }: SaveProps & MenuPartProps & { step: number }) {
  const clip = clipAt(timeline, step)
  const whole = wholeMatchOf(timeline)

  return (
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
  )
}

function FileChoice({ file, done }: MenuPartProps & { file: ReplayFile }) {
  return (
    <a href={file.href} download={file.fileName} className="btv-choice btv-save-choice" onClick={done}>
      <span>Replay file</span>
      <span className="btv-save-about">opens in Brawlhalla</span>
    </a>
  )
}

type SaveMenuProps = {
  timeline: Timeline
  step: number
  // none where the browser can't make a video, or before the match's art is there
  video: SavedVideo | undefined
  file: ReplayFile | undefined
}

// everything there is to save of the match; nothing to save is no menu
export function SaveMenu({ timeline, step, video, file }: SaveMenuProps) {
  if (!video && !file) {
    return null
  }

  return (
    <BarMenu name="Save" face="Save" className="btv-save">
      {(done) => (
        <>
          {video ? <VideoChoices timeline={timeline} video={video} step={step} done={done} /> : null}
          {file ? <FileChoice file={file} done={done} /> : null}
        </>
      )}
    </BarMenu>
  )
}

// a video that is done takes the line away by itself, and the play button gets the keyboard's focus from it
function useFocusBack(lineRef: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const line = lineRef.current

    return () => {
      if (line?.contains(document.activeElement)) {
        line.closest('.btv')?.querySelector<HTMLElement>('.btv-play')?.focus()
      }
    }
  }, [lineRef])
}

type SaveLineProps = SaveProps & { state: Exclude<SaveState, { status: 'idle' }> }

// what stands in the bar while a clip is picked or a video is made
export function SaveLine({ timeline, video, state }: SaveLineProps) {
  const lineRef = useRef<HTMLSpanElement>(null)

  useFocusBack(lineRef)

  const { status, stretch } = state
  const videoMs = videoMsOf(timeline, stretch)
  const about = `${(videoMs / 1000).toFixed(1)} s, ${sizeOf(videoMs)}`
  const copy = { picking: about, saving: 'Saving', failed: "Couldn't save the video" }[status]

  return (
    <span ref={lineRef} className="btv-bar-note btv-save-line" data-status={status}>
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
