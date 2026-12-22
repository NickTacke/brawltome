import type { RefObject } from 'react'
import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { MatchList } from '../matches-model'
import { holdLine, matchesInView } from './hold-line'
import type { FirstPage, LaterPages } from './match-pages'
import { joinPages, openPages, versionOf } from './match-pages'

export type MatchPages = {
  list: MatchList
  isLoading: boolean
  hasFailed: boolean
  showMore: () => void
  // how many presses of Show more the list has answered
  showMoreCount: number
}

type Shown = { first: FirstPage; later: LaterPages; showMoreCount: number }

export type LoadPage = (cursor: string) => Promise<MatchList>

function alone(first: FirstPage): LaterPages {
  return { version: versionOf(first), pages: [] }
}

// the first page reloads while an upload is read. once it brings other matches, the pages after it are read again, on
// to the matches in the window, and until they are there the list stays as it was: a shorter one would move what the
// visitor is looking at
export function useMatchPages(
  first: FirstPage,
  loadPage: LoadPage,
  listElement: RefObject<HTMLElement | null>,
): MatchPages {
  const [shown, setShown] = useState<Shown>(() => ({ first, later: alone(first), showMoreCount: 0 }))
  const [isLoading, setIsLoading] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  // how many pages after the first the visitor asked for
  const askedCount = useRef(0)
  const pressCount = useRef(0)
  const lastLoad = useRef(0)

  const version = versionOf(first)
  const isCurrent = shown.later.version === version
  const opened = shown.later.pages

  async function load(ids: string[]) {
    const thisLoad = ++lastLoad.current
    const wanted = { pageCount: askedCount.current, ids }
    const later = await openPages(first, isCurrent ? opened : [], wanted, loadPage).catch(() => null)

    // a newer first page or another press took over
    if (thisLoad !== lastLoad.current) {
      return
    }

    setIsLoading(false)

    if (later) {
      setHasFailed(false)
      show(later)

      return
    }

    // only a page the visitor asked for is worth an error
    setHasFailed(askedCount.current > 0)
    askedCount.current = Math.min(askedCount.current, opened.length)
    pressCount.current = shown.showMoreCount

    if (askedCount.current === 0 && !isCurrent) {
      show(alone(first))
    }
  }

  function show(later: LaterPages) {
    holdLine(listElement.current, () => setShown({ first, later, showMoreCount: pressCount.current }))
  }

  function showMore() {
    if (isLoading) {
      return
    }

    askedCount.current = opened.length + 1
    pressCount.current += 1
    setIsLoading(true)
    setHasFailed(false)
    void load([])
  }

  const follow = useEffectEvent(() => {
    if (!isCurrent || askedCount.current > opened.length) {
      void load(matchesInView(listElement.current))

      return
    }

    // back to the matches shown, so a load that began in between is for nothing
    lastLoad.current += 1
  })

  // before the browser paints, so a new first page that needs no other never comes a frame late
  useLayoutEffect(() => follow(), [version])

  return {
    list: joinPages(isCurrent ? first : shown.first, opened),
    isLoading,
    hasFailed,
    showMore,
    showMoreCount: shown.showMoreCount,
  }
}
