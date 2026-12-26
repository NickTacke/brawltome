import type { RefObject } from 'react'
import { useEffect, useState } from 'react'
import type { FilmControl, Shown } from './film-control'
import { createFilmControl } from './film-control'

type Film = {
  shown: Shown | null
  control: FilmControl
  // the floating film, which the control aims at
  panelRef: RefObject<HTMLDivElement | null>
}

// which part of the board the film is open for, and what opens and closes it. Escape closes it, and so does a press
// anywhere else once a tap opened it
export function useFilm(boardRef: RefObject<HTMLElement | null>, floats: boolean): Film {
  const [shown, setShown] = useState<Shown | null>(null)

  const [{ control, panelRef }] = useState(() => {
    const panel: RefObject<HTMLDivElement | null> = { current: null }
    const panelBox = () => panel.current?.getBoundingClientRect() ?? null

    return { panelRef: panel, control: createFilmControl(setShown, panelBox) }
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        control.close()
      }
    }

    const onPointerDown = (event: PointerEvent) => {
      const { target } = event

      const isInside =
        target instanceof Node && (boardRef.current?.contains(target) || panelRef.current?.contains(target))

      if (!isInside) {
        control.close()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onPointerDown)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onPointerDown)
      control.close()
    }
  }, [control, boardRef, panelRef])

  // a film under its panel moves with the page
  useEffect(() => {
    if (!floats) {
      return
    }

    window.addEventListener('scroll', control.scrolled, { passive: true })
    window.addEventListener('resize', control.scrolled)

    return () => {
      window.removeEventListener('scroll', control.scrolled)
      window.removeEventListener('resize', control.scrolled)
    }
  }, [control, floats])

  return { shown, control, panelRef }
}
