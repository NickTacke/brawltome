import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { useLatest } from '../use-latest'
import { ClipCaption } from './ClipCaption'
import type { Clip } from './clip'
import type { MiniShown } from './mini-control'
import { useClipLoop } from './use-clip-loop'
import { useMiniPlace } from './use-mini-place'

type MiniPlayerProps = {
  shown: MiniShown | null
  story: MatchStory
  replay: MatchReplay | null
  // which clip is on, for a press on the mark to play the same one
  onClip: (clip: Clip) => void
}

// the clip a mark is at: its first when it opens, and the next each time one ends
function useClipTurn(shown: MiniShown | null) {
  // the last one stays in the box while it fades
  const [kept, setKept] = useState<MiniShown | null>(shown)
  const [turn, setTurn] = useState(0)
  const goOn = useCallback(() => setTurn((now) => now + 1), [])

  if (shown && shown.clips !== kept?.clips) {
    setKept(shown)
    setTurn(0)
  }

  const clips = kept?.clips ?? []
  const index = turn % Math.max(clips.length, 1)

  return { clip: clips[index] ?? null, place: clips.length > 1 ? `${index + 1} of ${clips.length}` : null, goOn }
}

const boxLook =
  'pointer-events-none invisible fixed top-0 left-0 z-40 w-[28rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-md bg-raised opacity-0 shadow-2xl transition-[opacity,visibility] duration-150 ease-out data-[gliding=true]:transition-[opacity,visibility,translate] data-[open=true]:visible data-[open=true]:opacity-100 motion-reduce:transition-none'

// the one small replay of the page, beside whatever mark is pointed at. it plays that mark's moments again and again
export function MiniPlayer({ shown, story, replay, onClip }: MiniPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const progressRef = useRef<HTMLSpanElement>(null)
  const boxRef = useMiniPlace(shown)
  const { clip, place, goOn } = useClipTurn(shown)
  const landed = useClipLoop({ canvasRef, progressRef, clip: shown ? clip : null, replay, onEnd: goOn })
  const onClipRef = useLatest(onClip)

  useLayoutEffect(() => {
    if (clip) {
      onClipRef.current(clip)
    }
  }, [clip, onClipRef])

  return createPortal(
    <div ref={boxRef} aria-hidden="true" data-open={shown !== null} className={boxLook}>
      <canvas ref={canvasRef} className="block aspect-video w-full bg-ink" />
      <span className="block h-0.5 bg-white/10">
        <span ref={progressRef} className="block h-full origin-left bg-strong/70" />
      </span>
      {clip ? <ClipCaption clip={clip} story={story} landed={landed} place={place} /> : null}
    </div>,
    document.body,
  )
}
