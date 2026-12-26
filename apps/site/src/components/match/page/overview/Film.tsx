import type { RefObject } from 'react'
import { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Clip } from '../clips/clip'
import type { MatchReplay } from '../replay/match-replay'
import { FilmBody, useHasPicture } from './FilmBody'
import type { FilmControl, Shown } from './film-control'
import type { PlayerFilms } from './films'
import { cellsOf } from './films'
import { useFilmPlace } from './use-film-place'

// it comes and goes at once, and what sets it off from the page under it is a margin in the page's own colour, as
// between the panels of the board
const filmLook =
  'pointer-events-none invisible fixed top-0 left-0 z-40 overflow-hidden rounded-xl bg-raised shadow-[0_0_0_10px_var(--color-ink)] data-[open=true]:pointer-events-auto data-[open=true]:visible'

type FilmProps = {
  shown: Shown | null
  films: Map<number, PlayerFilms>
  replay: MatchReplay | null
  control: FilmControl
  filmRef: RefObject<HTMLDivElement | null>
  // every panel of the board, which the film stays out of
  boardRef: RefObject<HTMLElement | null>
  onPress: (clips: Clip[], index: number) => void
}

// the one film of the board, floating under it and as wide as the side of the player it is about. it stays where it
// is from one part to the next, and the pointer can go into it
export function Film({ shown, films, replay, control, filmRef, boardRef, onPress }: FilmProps) {
  // the last one stays in it, so the film has its size before it opens again
  const [kept, setKept] = useState(shown)

  if (shown && shown !== kept) {
    setKept(shown)
  }

  // it opens with its first whole picture, and stays open from one part to the next
  const [hasOpened, setHasOpened] = useState(false)
  const open = useCallback(() => setHasOpened(true), [])

  if (shown === null && hasOpened) {
    setHasOpened(false)
  }

  const cells = kept ? cellsOf(films.get(kept.slot), kept) : []
  const hasPicture = useHasPicture(cells, replay)

  useFilmPlace(filmRef, boardRef, shown, hasPicture)

  return createPortal(
    <div
      ref={filmRef}
      aria-hidden="true"
      data-open={shown !== null && (hasOpened || !hasPicture)}
      className={filmLook}
      onPointerEnter={control.hold}
      onPointerLeave={control.leave}
    >
      {kept ? (
        <FilmBody
          slot={kept.slot}
          part={kept}
          cells={cells}
          replay={replay}
          isShown={shown !== null}
          look="beside"
          onPress={onPress}
          onWhole={open}
        />
      ) : null}
    </div>,
    document.body,
  )
}
