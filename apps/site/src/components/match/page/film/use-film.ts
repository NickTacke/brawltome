import type { RefObject } from 'react'
import { use, useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../../../prefers-reduced-motion'
import type { Clip } from '../clips/clip'
import type { MatchReplay } from '../replay/match-replay'
import { StillsContext } from '../replay/stills'
import { useLatest } from '../use-latest'
import type { FilmView } from './film-loop'
import { playFilm, showFilmStill } from './film-loop'

type Filmed = {
  // null while nothing is shown, so nothing is drawn either
  clip: Clip | null
  replay: MatchReplay | null
  onEnd: () => void
  // keep it the same between renders
  viewAt?: FilmView
}

export type FilmRefs = {
  shownRef: RefObject<HTMLCanvasElement | null>
  draftRef: RefObject<HTMLCanvasElement | null>
  // the piece of the progress line that fills
  pieceRef: RefObject<HTMLElement | null>
}

type FilmState = FilmRefs & {
  // how many of the clip's hits have landed
  landed: number
  // the clip whose first whole picture is on show: before that there is nothing to open
  wholeOf: Clip | null
}

// plays the clip while there is one, on the canvases and the progress piece its refs are put on
export function useFilm({ clip, replay, onEnd, viewAt }: Filmed): FilmState {
  const { viewer } = use(StillsContext)
  const shownRef = useRef<HTMLCanvasElement>(null)
  const draftRef = useRef<HTMLCanvasElement>(null)
  const pieceRef = useRef<HTMLElement>(null)
  const [landed, setLanded] = useState(0)
  const [wholeOf, setWholeOf] = useState<Clip | null>(null)
  const onEndRef = useLatest(onEnd)

  // with nothing to play the canvases may be gone, and new ones start empty
  if (clip === null && wholeOf !== null) {
    setWholeOf(null)
  }

  useEffect(() => {
    const shown = shownRef.current
    const draft = draftRef.current

    if (!shown || !draft || !viewer || !clip || !replay) {
      return
    }

    const film = {
      shown,
      draft,
      viewer,
      replay,
      clip,
      viewAt,
      onFrame: (progress: number, nowLanded: number) => {
        setLanded(nowLanded)
        pieceRef.current?.style.setProperty('scale', `${progress} 1`)
      },
      onWhole: () => setWholeOf(clip),
      onEnd: () => onEndRef.current(),
    }

    return prefersReducedMotion() ? showFilmStill(film) : playFilm(film)
  }, [clip, replay, viewer, viewAt, onEndRef])

  return { shownRef, draftRef, pieceRef, landed: wholeOf === clip ? landed : 0, wholeOf }
}
