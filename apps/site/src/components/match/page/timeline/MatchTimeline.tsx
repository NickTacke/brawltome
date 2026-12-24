import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { momentClock } from '../../match-format'
import type { TimeStore } from '../../viewer/time-store'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { DamageLanes } from './DamageLanes'
import { damageLanesOf } from './damage-lanes'
import { HoverPicture } from './HoverPicture'
import { KoMarks } from './KoMarks'
import { shareOf, timeAfterKey } from './timeline-place'

type MatchTimelineProps = {
  story: MatchStory
  replay: MatchReplay | null
  time: TimeStore
  // null on a match without a replay: the lanes then only show the match
  onSeek: ((timeMs: number) => void) | null
  // what lies over the lanes, as wide and high as they are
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

// room before each lane for whose it is, and after it for who took the last stock
const laneRoom = 'pr-11 pl-13 max-lg:pr-7 max-lg:pl-10'

// the match as the damage everyone carried and the KOs that ended it. it is the replay's seek line, and shows any
// moment as a picture on the way there
export function MatchTimeline({ story, replay, time, onSeek, children }: MatchTimelineProps) {
  const sides = useMemo(() => damageLanesOf(story), [story])

  if (!onSeek) {
    return (
      <div className="relative">
        <div className={`pb-4 ${laneRoom}`}>
          <DamageLanes sides={sides} />
        </div>
        <div className={`pointer-events-none absolute inset-x-0 top-0 ${laneRoom}`}>
          <KoMarks sides={sides} story={story} />
        </div>
      </div>
    )
  }

  return (
    <SeekLine story={story} replay={replay} time={time} onSeek={onSeek} sides={sides}>
      {children}
    </SeekLine>
  )
}

type SeekLineProps = Omit<MatchTimelineProps, 'onSeek'> & {
  onSeek: (timeMs: number) => void
  sides: ReturnType<typeof damageLanesOf>
}

function SeekLine({ story, replay, time, onSeek, sides, children }: SeekLineProps) {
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
        className={`cursor-pointer touch-none pb-4 select-none ${laneRoom}`}
        onKeyDown={onKeyDown}
        {...handlers}
      >
        <div ref={trackRef} className="pointer-events-none relative">
          <DamageLanes sides={sides} />
          <span
            className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-strong"
            style={{ left: 'calc(var(--played, 0) * 100%)' }}
          />
          {hoverMs === null ? null : (
            <HoverPicture timeMs={hoverMs} share={shareOf(hoverMs, durationMs)} story={story} replay={replay} />
          )}
        </div>
      </div>
      <div className={`pointer-events-none absolute inset-x-0 top-0 ${laneRoom}`}>
        <KoMarks sides={sides} story={story} />
      </div>
      <div className={`pointer-events-none absolute inset-x-0 top-0 bottom-4 ${laneRoom}`}>
        <div className="relative h-full">{children}</div>
      </div>
    </div>
  )
}
