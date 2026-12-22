import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { useEffect, useMemo, useState } from 'react'
import type { ArtAdapter } from '../art-adapter'
import { backedBy } from '../stand-in-art/backed-art'
import type { PreloadState } from './use-preload'
import { usePreload } from './use-preload'

export type ShownArtOptions = {
  // the match's own art; none while it is still drawn, or when it never will be
  art: ArtAdapter | undefined
  // draws the match until its art is there
  standIn: ArtAdapter | undefined
  // how long the art may take before the stand-in plays the match. until then the stage shows alone, so art that
  // arrives at once never follows a flash of the stand-in
  standInAfterMs: number
  timeline: ReplayTimelineInput
  onError: ((error: Error) => void) | undefined
}

export type ShownArt = {
  // what the match is drawn with now; null while nothing can draw it yet
  drawn: ArtAdapter | null
  // what draws the frames of the match as it plays: the same, with the stand-in for what the art still loads
  live: ArtAdapter | null
  // the level without its players, while the art may still arrive at once
  stageOnly: ArtAdapter | null
  // whether the match's own art is there
  artState: PreloadState
  isStandIn: boolean
}

function useHasWaited(waitMs: number, key: unknown): boolean {
  const [waitedFor, setWaitedFor] = useState<unknown>(null)

  useEffect(() => {
    const timer = setTimeout(() => setWaitedFor(key), waitMs)

    return () => clearTimeout(timer)
  }, [waitMs, key])

  return waitMs <= 0 || waitedFor === key
}

// useShownArt picks what draws the match: its own art once that has loaded, the stand-in before
export function useShownArt(options: ShownArtOptions): ShownArt {
  const { art, standIn, timeline, onError } = options
  const artState = usePreload(art, timeline, onError)
  const standInState = usePreload(standIn, timeline, undefined)
  const hasWaited = useHasWaited(art && artState === 'loading' ? options.standInAfterMs : 0, art)
  const readyStandIn = standIn && standInState === 'ready' ? standIn : null
  const backed = useMemo(() => (art && readyStandIn ? backedBy(art, readyStandIn) : art), [art, readyStandIn])

  if (art && artState === 'ready') {
    return { drawn: art, live: backed ?? art, stageOnly: null, artState, isStandIn: false }
  }

  if (readyStandIn && hasWaited) {
    return { drawn: readyStandIn, live: readyStandIn, stageOnly: null, artState, isStandIn: true }
  }

  return { drawn: null, live: null, stageOnly: readyStandIn, artState, isStandIn: false }
}
