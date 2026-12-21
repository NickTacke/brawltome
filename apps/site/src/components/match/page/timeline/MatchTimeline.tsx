import type { MatchInsights } from '@brawltome/contracts'
import type { KeyboardEvent, PointerEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { momentClock } from '../../match-format'
import type { TimeStore } from '../../viewer/time-store'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { HoverPicture } from './HoverPicture'
import { StockRow } from './StockRow'
import { shareOf, timeAfterKey } from './timeline-place'

type MatchTimelineProps = {
  insights: MatchInsights
  story: MatchStory
  replay: MatchReplay | null
  time: TimeStore
  onSeek: (timeMs: number) => void
}

// where the rows' portraits end and time begins
const gutter = '1.75rem'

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

// the match as each player's stocks. it is the replay's seek line, and shows any moment as a picture on the way there
export function MatchTimeline({ insights, story, replay, time, onSeek }: MatchTimelineProps) {
  const { durationMs, players, kos } = story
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
    <div
      ref={rootRef}
      role="slider"
      tabIndex={0}
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={Math.round(durationMs / 1000)}
      aria-valuenow={0}
      className="relative cursor-pointer touch-none px-4 pb-3 select-none"
      onKeyDown={onKeyDown}
      {...handlers}
    >
      {players.map((player) => (
        <StockRow
          key={player.slot}
          player={player}
          stocks={insights.insights.players.find((entry) => entry.slot === player.slot)?.stocks ?? []}
          kos={kos}
          durationMs={durationMs}
          isDense={players.length > 2}
        />
      ))}
      <div
        ref={trackRef}
        className="pointer-events-none absolute top-1 right-4 bottom-2"
        style={{ left: `calc(1rem + ${gutter})` }}
      >
        <span
          className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-strong"
          style={{ left: 'calc(var(--played, 0) * 100%)' }}
        />
        {hoverMs === null ? null : (
          <HoverPicture timeMs={hoverMs} share={shareOf(hoverMs, durationMs)} story={story} replay={replay} />
        )}
      </div>
    </div>
  )
}
