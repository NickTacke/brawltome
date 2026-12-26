import type { RefObject } from 'react'
import { useLayoutEffect } from 'react'
import type { Shown } from './film-control'
import { placeFilm } from './film-place'

// the part of the film's box that is not its picture
function stripOf(film: HTMLElement): { height: number; hasPicture: boolean } {
  const picture = film.querySelector<HTMLElement>('[data-film-picture]')

  return { height: film.offsetHeight - (picture?.offsetHeight ?? 0), hasPicture: picture !== null }
}

type Placed = { film: HTMLElement; side: Element; board: Element; panel: Element }

function place({ film, side, board, panel }: Placed): void {
  const sideBox = side.getBoundingClientRect()

  film.style.width = `${Math.round(sideBox.width)}px`

  const spot = { side: sideBox, board: board.getBoundingClientRect(), panel: panel.getBoundingClientRect() }

  const { left, top, pictureHeight } = placeFilm(spot, stripOf(film), {
    width: window.innerWidth,
    height: window.innerHeight,
  })

  film.style.setProperty('--picture-height', `${Math.round(pictureHeight)}px`)
  film.style.translate = `${Math.round(left)}px ${Math.round(top)}px`
}

// puts the film under the board, as wide as the side of the player it is about, and keeps it there while the page moves.
// the picture's height is set here too, before the clip is drawn for it
export function useFilmPlace(
  filmRef: RefObject<HTMLDivElement | null>,
  boardRef: RefObject<HTMLElement | null>,
  shown: Shown | null,
  // the film is placed again when its picture comes or goes
  hasPicture: boolean,
): void {
  useLayoutEffect(() => {
    const film = filmRef.current
    const board = boardRef.current
    const panel = shown?.mark.closest('[data-panel]')
    const side = shown?.mark.closest('[data-side]')

    if (!film || !board || !panel || !side) {
      return
    }

    const placeAgain = () => place({ film, side, board, panel })

    placeAgain()
    window.addEventListener('scroll', placeAgain, { passive: true })
    window.addEventListener('resize', placeAgain)

    return () => {
      window.removeEventListener('scroll', placeAgain)
      window.removeEventListener('resize', placeAgain)
    }
  }, [filmRef, boardRef, shown, hasPicture])
}
