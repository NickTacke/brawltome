import type { Timeline } from '@brawltome/replay-core'
import { timeAt } from '@brawltome/replay-core'
import type { RefObject } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { FightMoment } from '../video/moments'
import type { Stretch } from '../video/stretch'
import { clipAt, megabytesOf, videoMsOf, wholeMatchOf } from '../video/stretch'
import type { BusyState, SavedVideo } from '../video/use-saved-video'
import { isMatchSaved } from '../video/use-saved-video'
import { BarMenu } from './BarMenu'
import { formatDuration, formatLength } from './format'
import { MomentPicture } from './MomentPicture'
import { pressKeepingFocus } from './StageNote'

// the match's own .replay file, on the page's server
export type ReplayFile = { href: string; fileName: string }

// the address that opens the match at a time, in whole ms from its first step
export type MomentLink = (timeMs: number) => string

const sizeOf = (videoMs: number) => `${Math.max(1, Math.round(megabytesOf(videoMs)))} MB`

type ChoiceProps = {
  label: string
  timeline: Timeline
  stretch: Stretch
  draw: (canvas: HTMLCanvasElement) => boolean
  onChoose: () => void
}

function VideoChoice({ label, timeline, stretch, draw, onChoose }: ChoiceProps) {
  const videoMs = videoMsOf(timeline, stretch)

  return (
    <button
      type="button"
      className="btv-choice btv-save-video"
      onClick={(event) => pressKeepingFocus(event.currentTarget, onChoose)}
    >
      <MomentPicture draw={draw} />
      <span className="btv-save-choice">
        <span>{label}</span>
        <span className="btv-save-about">
          {formatLength(videoMs)} · {sizeOf(videoMs)}
        </span>
      </span>
    </button>
  )
}

// a picture of the match at a step, on the players given or as the game's camera showed it
export type DrawMoment = (canvas: HTMLCanvasElement, step: number, slots?: number[]) => boolean

export type SaveVideos = {
  timeline: Timeline
  video: SavedVideo
  step: number
  moments: FightMoment[]
  drawMoment: DrawMoment
}

type MenuPartProps = { done: () => void }

function VideoChoices({ timeline, video, step, moments, drawMoment, done }: SaveVideos & MenuPartProps) {
  // as it was when the menu opened, so a match that plays on doesn't change it under the pointer
  const [clip] = useState(() => clipAt(timeline, step, moments))
  const { stretch, about } = clip

  return (
    <div className="btv-save-videos">
      <VideoChoice
        label="Clip"
        timeline={timeline}
        stretch={stretch}
        draw={(canvas) => drawMoment(canvas, about?.shownStep ?? stretch.toStep, about?.slots)}
        onChoose={() => {
          video.pick(stretch)
          done()
        }}
      />
      <VideoChoice
        label="Match"
        timeline={timeline}
        stretch={wholeMatchOf(timeline)}
        draw={(canvas) => drawMoment(canvas, timeline.startStep)}
        onChoose={() => {
          video.saveMatch()
          done()
        }}
      />
    </div>
  )
}

function FileChoice({ file, done }: MenuPartProps & { file: ReplayFile }) {
  return (
    <a href={file.href} download={file.fileName} className="btv-choice btv-save-choice btv-save-row" onClick={done}>
      <span>Replay file</span>
      <span className="btv-save-about">.replay</span>
    </a>
  )
}

const copiedWords = { copied: 'Link copied', failed: "Couldn't copy" }

export type LinkedMoment = { timeline: Timeline; step: number; linkTo: MomentLink }

// stays open on a press, to say that the link is copied
function LinkChoice({ timeline, step, linkTo }: LinkedMoment) {
  // the moment the menu was opened at, also while the match plays on
  const [timeMs] = useState(() => Math.round(timeAt(timeline, step)))
  const [copy, setCopy] = useState<keyof typeof copiedWords>()

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(linkTo(timeMs))
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
  }

  return (
    <div>
      <button type="button" className="btv-choice btv-save-choice btv-save-row" onClick={() => void copyLink()}>
        <span>{copy ? copiedWords[copy] : `Link to ${formatDuration(timeMs)}`}</span>
        {copy ? null : <span className="btv-save-about">Copy</span>}
      </button>
      <span className="btv-said" role="status">
        {copy ? copiedWords[copy] : ''}
      </span>
    </div>
  )
}

type SaveMenuProps = {
  // none where the browser can't make a video, or before the match's art is there
  videos?: SaveVideos
  file: ReplayFile | undefined
  // none before the match can play
  link?: LinkedMoment
}

// everything there is to take along of the match; nothing is no menu
export function SaveMenu({ videos, file, link }: SaveMenuProps) {
  if (!videos && !file && !link) {
    return null
  }

  return (
    <BarMenu name="Save" face="Save" className="btv-save">
      {(done) => (
        <>
          {videos ? <VideoChoices {...videos} done={done} /> : null}
          {link || file ? (
            <div className="btv-save-rows">
              {link ? <LinkChoice {...link} /> : null}
              {file ? <FileChoice file={file} done={done} /> : null}
            </div>
          ) : null}
        </>
      )}
    </BarMenu>
  )
}

// what stands in the line can go by itself, once a video is done, and the play button gets the keyboard's focus from it
function useFocusBack(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const element = ref.current

    return () => {
      if (element?.contains(document.activeElement)) {
        element.closest('.btv')?.querySelector<HTMLElement>('.btv-play')?.focus()
      }
    }
  }, [ref])
}

function CancelButton({ onCancel }: { onCancel: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)

  useFocusBack(ref)

  return (
    <button
      ref={ref}
      type="button"
      className="btv-button"
      onClick={(event) => pressKeepingFocus(event.currentTarget, onCancel)}
    >
      Cancel
    </button>
  )
}

type SaveLineProps = { timeline: Timeline; video: SavedVideo; state: BusyState }

function copyOf(state: BusyState, about: string): string {
  switch (state.status) {
    case 'picking': {
      return about
    }

    case 'saving': {
      return 'Saving'
    }

    case 'saved': {
      return `Saved · ${about}`
    }

    case 'failed': {
      return "Couldn't save"
    }
  }
}

// to a tenth, as little as a key moves a clip's end, but a match is as long as its clock says
function aboutOf(timeline: Timeline, { stretch }: BusyState): string {
  const videoMs = videoMsOf(timeline, stretch)
  const isWhole = stretch.fromStep <= timeline.startStep && stretch.toStep >= timeline.endStep
  const length = isWhole ? formatLength(videoMs) : `${(videoMs / 1000).toFixed(1)} s`

  return `${length} · ${sizeOf(videoMs)}`
}

// what stands in the bar while a clip is picked or a video is made
export function SaveLine({ timeline, video, state }: SaveLineProps) {
  const lineRef = useRef<HTMLSpanElement>(null)

  useFocusBack(lineRef)

  const { status } = state
  const isWhole = isMatchSaved(state)
  const canSave = status === 'picking' || status === 'failed'

  return (
    <span ref={lineRef} className="btv-bar-note btv-save-line" data-part={isWhole ? 'match' : 'clip'}>
      <span className="btv-bar-note-copy" role={status === 'picking' ? undefined : 'status'}>
        {copyOf(state, aboutOf(timeline, state))}
        {status === 'saving' ? (
          <span className="btv-note-share" aria-hidden="true">
            {` ${state.percent}%`}
          </span>
        ) : null}
      </span>
      {canSave ? (
        <button
          type="button"
          className="btv-button btv-raised"
          onClick={(event) => pressKeepingFocus(event.currentTarget, isWhole ? video.saveMatch : video.saveClip)}
        >
          {status === 'failed' ? 'Try again' : 'Save'}
        </button>
      ) : null}
      {status === 'saved' ? null : <CancelButton onCancel={video.cancel} />}
    </span>
  )
}
