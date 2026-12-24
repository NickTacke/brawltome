import type { ReplayTimelineInput } from '@brawltome/replay-core'
import type { ArtAdapter, ViewerArt } from '@brawltome/replay-drawing'
import { useEffect, useState } from 'react'
import type { PreloadState } from './use-preload'
import { usePreload } from './use-preload'

export type ShownArtOptions = {
  // the match's own art; none while it is still drawn, or when it never will be
  art: ViewerArt | undefined
  // draws the match until its art is there
  standIn: ViewerArt | undefined
  // how long the art may take before the stand-in plays the match. until then the stage shows alone, so art that
  // arrives at once never follows a flash of the stand-in. a match the stand-in plays already never waits again
  standInAfterMs: number
  timeline: ReplayTimelineInput
  onError: ((error: Error) => void) | undefined
}

export type ShownArt = {
  // what the match is drawn with now; null while nothing can draw it yet
  drawn: ViewerArt | null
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

// whether this match has been shown with its players, by the stand-in or by art that was there at once. from then on
// the stand-in plays it whenever the art isn't there: art that is loaded again, or that arrives while the match
// plays, takes over a match that never stopped
function useHasPlayed(standIn: ArtAdapter | null, timeline: ReplayTimelineInput, isPlaying: boolean): boolean {
  const [played, setPlayed] = useState<{ standIn: ArtAdapter; timeline: ReplayTimelineInput } | null>(null)
  const hasPlayed = standIn !== null && played?.standIn === standIn && played.timeline === timeline

  if (standIn && isPlaying && !hasPlayed) {
    setPlayed({ standIn, timeline })
  }

  return hasPlayed
}

// useShownArt picks what draws the match: its own art once that has loaded, the stand-in before
export function useShownArt(options: ShownArtOptions): ShownArt {
  const { art, standIn, timeline, onError } = options
  const artState = usePreload(art, timeline, onError)
  const standInState = usePreload(standIn, timeline, undefined)
  const hasWaited = useHasWaited(art && artState === 'loading' ? options.standInAfterMs : 0, art)
  const readyStandIn = standIn && standInState === 'ready' ? standIn : null
  const isArtReady = art !== undefined && artState === 'ready'
  const hasPlayed = useHasPlayed(readyStandIn, timeline, hasWaited || isArtReady)

  if (art && isArtReady) {
    return { drawn: art, stageOnly: null, artState, isStandIn: false }
  }

  if (readyStandIn && (hasWaited || hasPlayed)) {
    return { drawn: readyStandIn, stageOnly: null, artState, isStandIn: true }
  }

  return { drawn: null, stageOnly: readyStandIn, artState, isStandIn: false }
}
