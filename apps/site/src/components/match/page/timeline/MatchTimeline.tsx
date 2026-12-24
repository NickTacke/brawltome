import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { momentClock } from '../../match-format'
import type { TimeStore } from '../../viewer/time-store'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { HoverPicture } from './HoverPicture'
import { KoMarks } from './KoMarks'
import { shareOf, timeAfterKey } from './timeline-place'

type MatchTimelineProps = {
  story: MatchStory
  replay: MatchReplay | null
  time: TimeStore
  // null on a match without a replay: the line then only shows its KOs
  onSeek: ((timeMs: number) => void) | null
  // what lies over the line, as wide and high as it is
  children?: ReactNode
}

// moves the playhead without drawing the timeline again
function usePlayhead(time: TimeStore, durationMs: number) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const follow = () => {
      const element = ref.current

      element?.style.setProperty('--played', String(shareOf(time.get(), durationMs)))
      element?.setAttribute('aria-valuenow', String(Math.round(time.get() / 1000)))
      element?.setAttribute('aria-valuetext', momentClock(time.get()))
    }

    follow()

    return time.subscribe(follow)
  }, [time, durationMs])

  return ref
}

function useTimePointer(durationMs: number, onSeek: (timeMs: number) => void) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [hoverMs, setHoverMs] = useState<number | null>(null)

  const timeAt = (event: PointerEvent) => {
    const box = trackRef.current?.getBoundingClientRect()

    return box && box.width > 0 ? shareOf(event.clientX - box.left, box.width) * durationMs : 0
  }

  return {
    trackRef,
    hoverMs,
    handlers: {
      onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) {
          return
        }

        event.currentTarget.setPointerCapture(event.pointerId)
        onSeek(timeAt(event))
      },
      onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
        const isDragging = event.currentTarget.hasPointerCapture(event.pointerId)

        setHoverMs(isDragging ? null : timeAt(event))

        if (isDragging) {
          onSeek(timeAt(event))
        }
      },
      onPointerLeave: () => setHoverMs(null),
    },
  }
}

// in line with the header and the controls
const lineRoom = 'px-6 max-lg:px-4'

function Line({ children }: { children?: ReactNode }) {
  return (
    <span className="relative flex h-5 items-center">
      <span className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
        <span className="block h-full w-full origin-left bg-soft [transform:scaleX(var(--played,0))]" />
      </span>
      {children}
    </span>
  )
}

// the replay's seek line with the KOs on it. it shows any moment as a picture on the way there
export function MatchTimeline({ story, replay, time, onSeek, children }: MatchTimelineProps) {
  if (!onSeek) {
    return (
      <div className="relative">
        <div className={`pb-4 ${lineRoom}`}>
          <Line />
        </div>
        <div className={`pointer-events-none absolute inset-x-0 top-0 ${lineRoom}`}>
          <KoMarks story={story} />
        </div>
      </div>
    )
  }

  return (
    <SeekLine story={story} replay={replay} time={time} onSeek={onSeek}>
      {children}
    </SeekLine>
  )
}

type SeekLineProps = Omit<MatchTimelineProps, 'onSeek'> & { onSeek: (timeMs: number) => void }

function SeekLine({ story, replay, time, onSeek, children }: SeekLineProps) {
  const { durationMs } = story
  const rootRef = usePlayhead(time, durationMs)
  const { trackRef, hoverMs, handlers } = useTimePointer(durationMs, onSeek)

  const onKeyDown = (event: KeyboardEvent) => {
    const isShortcut = event.altKey || event.ctrlKey || event.metaKey
    const timeMs = isShortcut ? null : timeAfterKey(event.key, time.get(), durationMs)

    if (timeMs !== null) {
      event.preventDefault()
      onSeek(timeMs)
    }
  }

  return (
    <div className="relative">
      <div
        ref={rootRef}
        role="slider"
        tabIndex={0}
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.round(durationMs / 1000)}
        aria-valuenow={0}
        className={`cursor-pointer touch-none pb-4 select-none ${lineRoom}`}
        onKeyDown={onKeyDown}
        {...handlers}
      >
        <div ref={trackRef} className="pointer-events-none relative">
          <Line>
            <span
              className="absolute inset-y-0 w-1 -translate-x-1/2 rounded-full bg-strong"
              style={{ left: 'calc(var(--played, 0) * 100%)' }}
            />
          </Line>
          {hoverMs === null ? null : (
            <HoverPicture timeMs={hoverMs} share={shareOf(hoverMs, durationMs)} story={story} replay={replay} />
          )}
        </div>
      </div>
      <div className={`pointer-events-none absolute inset-x-0 top-0 ${lineRoom}`}>
        <KoMarks story={story} />
      </div>
      <div className={`pointer-events-none absolute inset-x-0 top-0 bottom-4 ${lineRoom}`}>
        <div className="relative h-full">{children}</div>
      </div>
    </div>
  )
}
