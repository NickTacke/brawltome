import type { ReplayClip } from '@brawltome/replay-viewer'
import type { KeyboardEvent, PointerEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { momentClock } from '../../match-format'
import type { Store, TimeStore } from '../../viewer/time-store'
import { useStoreValue } from '../../viewer/time-store'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import type { FoundMoment } from '../search/search-option'
import { FoundMarks } from './FoundMarks'
import { HoverPicture } from './HoverPicture'
import { KoMarks } from './KoMarks'
import { shareOf, timeAfterKey } from './timeline-place'

type MatchTimelineProps = {
  story: MatchStory
  replay: MatchReplay | null
  time: TimeStore
  // null on a match without a replay: the line then only shows its KOs
  onSeek: ((timeMs: number) => void) | null
  // the clip being picked, when the viewer shows only the part of the line round it
  picked: Store<ReplayClip | null>
  // the keys move that clip from where it starts, and the replay from where it is without one
  clipStartMs: () => number | null
  // the openings that were searched for, null while everything is shown
  found: FoundMoment[] | null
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

// as high as the controls' row it stands in, or as a finger needs where it is the replay's bottom edge
const lineLook = 'relative h-[48px] w-full @max-[900px]:h-7'

const rail =
  'h-1 w-full overflow-hidden rounded-full bg-white/15 @max-[560px]:h-[3px] @max-[560px]:rounded-none @max-[560px]:bg-[color-mix(in_srgb,white_28%,var(--ground))]'

function Rail() {
  return (
    <span className="absolute inset-0 flex items-center">
      <span className={rail}>
        <span className="block h-full w-full origin-left bg-soft [transform:scaleX(var(--played,0))]" />
      </span>
    </span>
  )
}

// over the faces, and whole at either end of the line
function Playhead() {
  return (
    <span
      className="absolute top-1/2 z-1 h-[22px] w-[3px] -translate-1/2 rounded-full bg-strong ring-[1.5px] ring-(--ground) @max-[560px]:w-1"
      style={{ left: 'clamp(2px, calc(var(--played, 0) * 100%), calc(100% - 2px))' }}
    />
  )
}

// the replay's seek line with the KOs on it, in the viewer's control bar. it shows any moment as a picture on the way
// there
export function MatchTimeline({ onSeek, ...line }: MatchTimelineProps) {
  const { story, found } = line

  if (!onSeek) {
    return (
      <div className={lineLook}>
        <Rail />
        {found ? <FoundMarks moments={found} durationMs={story.durationMs} /> : null}
        <KoMarks story={story} found={found} />
      </div>
    )
  }

  return <SeekLine {...line} onSeek={onSeek} />
}

type SeekLineProps = Omit<MatchTimelineProps, 'onSeek'> & { onSeek: (timeMs: number) => void }

function SeekLine({ story, replay, time, onSeek, picked, clipStartMs, found }: SeekLineProps) {
  const { durationMs } = story
  const rootRef = usePlayhead(time, durationMs)
  const { trackRef, hoverMs, handlers } = useTimePointer(durationMs, onSeek)
  const isPicking = useStoreValue(picked) !== null

  const onKeyDown = (event: KeyboardEvent) => {
    const isShortcut = event.altKey || event.ctrlKey || event.metaKey
    const timeMs = isShortcut ? null : timeAfterKey(event.key, clipStartMs() ?? time.get(), durationMs)

    if (timeMs !== null) {
      event.preventDefault()
      onSeek(timeMs)
    }
  }

  return (
    <div className={lineLook}>
      <div
        ref={rootRef}
        role="slider"
        tabIndex={0}
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.round(durationMs / 1000)}
        aria-valuenow={0}
        className="h-full cursor-pointer touch-none rounded-md select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        onKeyDown={onKeyDown}
        {...handlers}
      >
        <div ref={trackRef} className="pointer-events-none relative h-full">
          <Rail />
          {found ? <FoundMarks moments={found} durationMs={durationMs} /> : null}
          <Playhead />
          {hoverMs === null || isPicking ? null : (
            <HoverPicture timeMs={hoverMs} share={shareOf(hoverMs, durationMs)} story={story} replay={replay} />
          )}
        </div>
      </div>
      <KoMarks story={story} found={found} />
    </div>
  )
}
