import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../../../prefers-reduced-motion'

// a list the reader is scrolling is left alone for this long
const handsOffMs = 4000
// how far down the list the moment being played sits
const restShare = 0.3

function targetOf(list: HTMLElement, row: HTMLElement) {
  return {
    top: row.offsetTop - (list.clientHeight - row.offsetHeight) * restShare,
    left: row.offsetLeft - (list.clientWidth - row.offsetWidth) / 2,
  }
}

// keeps the moment being played in view, moving the list alone and never the page
export function useListFollow(listRef: RefObject<HTMLElement | null>, index: number): void {
  const scrolledAtRef = useRef(Number.NEGATIVE_INFINITY)

  useEffect(() => {
    const list = listRef.current

    if (!list) {
      return
    }

    const onScrolled = () => {
      scrolledAtRef.current = performance.now()
    }

    list.addEventListener('wheel', onScrolled, { passive: true })
    list.addEventListener('touchmove', onScrolled, { passive: true })

    return () => {
      list.removeEventListener('wheel', onScrolled)
      list.removeEventListener('touchmove', onScrolled)
    }
  }, [listRef])

  useEffect(() => {
    const list = listRef.current
    const row = list?.querySelector<HTMLElement>(`[data-moment="${index}"]`)
    const isInUse = performance.now() - scrolledAtRef.current < handsOffMs

    if (!list || !row || isInUse) {
      return
    }

    list.scrollTo({ ...targetOf(list, row), behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [listRef, index])
}
