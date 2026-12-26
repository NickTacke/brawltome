import type { ViewerArt } from '@brawltome/match-drawing'
import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { useState } from 'react'
import type { PreloadState } from './use-preload'
import { usePreload } from './use-preload'

export type ShownArtOptions = {
  // the match's own art; none while it is still drawn, or when it never will be
  art: ViewerArt | undefined
  // draws a match without art of its own, and one whose art failed
  standIn: ViewerArt | undefined
  // nothing draws the match while its art is on its way, so it never opens with the stand-in. a match the stand-in
  // plays already never waits again
  waitsForArt: boolean
  timeline: ReplayTimelineInput
  onError: ((error: Error) => void) | undefined
}

export type ShownArt = {
  // what the match is drawn with now; null while nothing can draw it yet
  drawn: ViewerArt | null
  // whether the match's own art is there
  artState: PreloadState
  isStandIn: boolean
}

// whether this match has been shown with its players, by the stand-in or by its own art. from then on
// the stand-in plays it whenever the art isn't there: art that is loaded again, or that arrives while the match
// plays, takes over a match that never stopped
function useHasPlayed(standIn: ViewerArt | null, timeline: ReplayTimelineInput, isPlaying: boolean): boolean {
  const [played, setPlayed] = useState<{ standIn: ViewerArt; timeline: ReplayTimelineInput } | null>(null)
  const hasPlayed = standIn !== null && played?.standIn === standIn && played.timeline === timeline

  if (standIn && isPlaying && !hasPlayed) {
    setPlayed({ standIn, timeline })
  }

  return hasPlayed
}

// useShownArt picks what draws the match: its own art once that has loaded, or the stand-in where there is none to
// wait for
export function useShownArt(options: ShownArtOptions): ShownArt {
  const { art, standIn, timeline, onError } = options
  const artState = usePreload(art, timeline, onError)
  const standInState = usePreload(standIn, timeline, undefined)
  const isWaiting = options.waitsForArt && artState === 'loading'
  const readyStandIn = standIn && standInState === 'ready' ? standIn : null
  const isArtReady = art !== undefined && artState === 'ready'
  const hasPlayed = useHasPlayed(readyStandIn, timeline, !isWaiting || isArtReady)

  if (art && isArtReady) {
    return { drawn: art, artState, isStandIn: false }
  }

  if (readyStandIn && (!isWaiting || hasPlayed)) {
    return { drawn: readyStandIn, artState, isStandIn: true }
  }

  return { drawn: null, artState, isStandIn: false }
}
