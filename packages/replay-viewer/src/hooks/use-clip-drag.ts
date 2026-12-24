import type { Timeline } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'
import type { PointerEvent, RefObject } from 'react'
import { useEffect, useRef } from 'react'
import type { Stretch } from '../video/stretch'
import { movedTo } from '../video/stretch'
import type { SavedVideo } from '../video/use-saved-video'
import type { Playback } from './use-playback'
import { useFrameLoop } from './use-playback'

// what of a clip can be taken hold of
export type ClipPart = 'fromStep' | 'toStep' | 'whole'

type Drag = {
  part: ClipPart
  pointerId: number
  atPx: number
  // from the pointer to what it took hold of
  offsetSteps: number
  wasPlaying: boolean
  hasMoved: boolean
  // where the clip went, which can be a render ahead of the one shown
  moved: Stretch
}

// a press that goes no further than this is no drag
const stillPx = 3
// a drag this near the line's edge moves the line on under it, by its own length in this long
const edgePx = 24
const windowSlideMs = 2000
// how much is seen up to an end that was moved
const beforeEndMs = 2000

type ClipDrag = {
  layerRef: RefObject<HTMLElement | null>
  timeline: Timeline
  stretch: Stretch
  window: Stretch
  canDrag: boolean
  isHeld: boolean
  video: SavedVideo
  playback: Playback
}

// drags a clip by its ends or as a whole. the replay shows what is dragged, and plays the clip again after it
export function useClipDrag({ layerRef, timeline, stretch, window, canDrag, isHeld, video, playback }: ClipDrag) {
  const dragRef = useRef<Drag | null>(null)

  // what was dragged is gone once the clip is saved, and never tells that the pointer was let go
  useEffect(() => {
    if (!canDrag) {
      dragRef.current = null
    }
  }, [canDrag])

  const stepAtPx = (px: number) => {
    const box = layerRef.current?.getBoundingClientRect()
    const share = box && box.width > 0 ? (px - box.left) / box.width : 0

    return timeline.startStep + share * (timeline.endStep - timeline.startStep)
  }

  const moveTo = (part: ClipPart, step: number) => {
    const wanted = part === 'whole' ? movedTo(timeline, stretch, step) : { ...stretch, [part]: step }
    const moved = video.move(wanted)

    if (moved) {
      playback.seek(moved[part === 'whole' ? 'fromStep' : part])
    }

    return moved
  }

  const roomOf = () => layerRef.current?.closest('.btv-seek')?.getBoundingClientRect()

  // no further than the line can be seen, which goes on under a pointer that is past its edge
  const follow = (drag: Drag) => {
    const room = roomOf()
    const px = room && room.width > 0 ? Math.min(Math.max(drag.atPx, room.left), room.right) : drag.atPx

    drag.moved = moveTo(drag.part, stepAtPx(px) + drag.offsetSteps) ?? drag.moved
  }

  const onPointerDown = (part: ClipPart) => (event: PointerEvent<HTMLElement>) => {
    // a second finger leaves the first one its drag
    if (event.button !== 0 || dragRef.current) {
      return
    }

    event.currentTarget.setPointerCapture(event.pointerId)

    const step = stretch[part === 'whole' ? 'fromStep' : part]

    dragRef.current = {
      part,
      pointerId: event.pointerId,
      atPx: event.clientX,
      offsetSteps: step - stepAtPx(event.clientX),
      wasPlaying: playback.playing,
      hasMoved: false,
      moved: stretch,
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current

    if (drag?.pointerId !== event.pointerId || (!drag.hasMoved && Math.abs(event.clientX - drag.atPx) <= stillPx)) {
      return
    }

    if (!drag.hasMoved) {
      drag.hasMoved = true
      playback.setPlaying(false)
    }

    drag.atPx = event.clientX
    follow(drag)
  }

  // a press inside the clip shows the match there
  const press = ({ part, atPx }: Drag) => {
    if (part === 'whole') {
      playback.seek(stepAtPx(atPx))
    }
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current

    if (drag?.pointerId !== event.pointerId) {
      return
    }

    dragRef.current = null

    if (!drag.hasMoved) {
      return press(drag)
    }

    if (!drag.wasPlaying) {
      return
    }

    const { fromStep, toStep } = drag.moved
    const nearEnd = Math.max(fromStep, toStep - beforeEndMs / stepMsOf(timeline))

    playback.seek(drag.part === 'toStep' ? nearEnd : fromStep)
    playback.setPlaying(true)
  }

  // the line goes on under a pointer that rests at its edge
  useFrameLoop(isHeld, (elapsedMs) => {
    const drag = dragRef.current
    const box = roomOf()

    if (!drag?.hasMoved || !box) {
      return
    }

    const isBefore = drag.atPx < box.left + edgePx
    const isAfter = drag.atPx > box.right - edgePx

    if (isBefore || isAfter) {
      video.slide(((isBefore ? -1 : 1) * elapsedMs * (window.toStep - window.fromStep)) / windowSlideMs)
      follow(drag)
    }
  })

  const handlers = (part: ClipPart) => ({
    onPointerDown: onPointerDown(part),
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
  })

  return { handlers, moveTo }
}
