import { useCallback, useRef, useState } from 'react'
import { prefersReducedMotion } from '../../../prefers-reduced-motion'

// where the reader was when a mark took them to the replay
type Place = { scrollY: number; mark: HTMLElement; isByKey: boolean }

export function scrollPage(top: number): void {
  window.scrollTo({ top, behavior: prefersReducedMotion() ? 'instant' : 'smooth' })
}

function titleOf(mark: HTMLElement): string {
  return mark.closest('section')?.getAttribute('data-title') ?? 'the stats'
}

// takes the page to the replay at its top, and back to where the reader was
export function useWayBack() {
  const placeRef = useRef<Place | null>(null)
  const [title, setTitle] = useState<string | null>(null)
  const [name, setName] = useState('')

  const goUp = useCallback((mark: HTMLElement, isByKey: boolean) => {
    placeRef.current = { scrollY: window.scrollY, mark, isByKey }
    setTitle(titleOf(mark))
    setName(mark.closest('[data-set]')?.getAttribute('data-set') ?? titleOf(mark))
    scrollPage(0)
  }, [])

  const forget = useCallback(() => {
    placeRef.current = null
    setTitle(null)
  }, [])

  const goBack = useCallback(() => {
    const place = placeRef.current

    forget()

    if (!place) {
      return
    }

    scrollPage(place.scrollY)

    if (place.isByKey) {
      place.mark.focus({ preventScroll: true })
    }
  }, [forget])

  return { title, name, goUp, goBack, forget }
}
