import type { RefObject } from 'react'
import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { ListMatch, MatchList } from '../matches-model'
import { useKeptState } from '../memory/use-kept-state'
import { holdLine, matchesInView } from './hold-line'
import type { FirstPage, LaterPages, LoadPage } from './match-pages'
import { joinPages, openPages, versionOf } from './match-pages'

export type MatchPages<Match = ListMatch> = {
  list: MatchList<Match>
  isLoading: boolean
  hasFailed: boolean
  showMore: () => void
  // how many presses of Show more the list has answered
  showMoreCount: number
}

type Shown<Match> = { first: FirstPage<Match>; later: LaterPages<Match>; showMoreCount: number }

function nextFrame(): Promise<number> {
  return new Promise((resolve) => {
    requestAnimationFrame(resolve)
  })
}

function alone<Match extends { id: string }>(first: FirstPage<Match>): LaterPages<Match> {
  return { version: versionOf(first), pages: [] }
}

// the first page reloads while an upload is read. once it brings other matches, the pages after it are read again, far
// enough to keep the matches in the window. until they are there the list stays as it was: a shorter one would move
// what the visitor is looking at
export function useMatchPages<Match extends { id: string }>(
  first: FirstPage<Match>,
  loadPage: LoadPage<Match>,
  listElement: RefObject<HTMLElement | null>,
): MatchPages<Match> {
  const [shown, setShown] = useKeptState<Shown<Match>>('pages', () => ({
    first,
    later: alone(first),
    showMoreCount: 0,
  }))

  const [isLoading, setIsLoading] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  // how many pages after the first the visitor asked for
  const askedCount = useRef(shown.later.pages.length)
  const pressCount = useRef(shown.showMoreCount)
  const lastLoad = useRef(0)

  const version = versionOf(first)
  const isCurrent = shown.later.version === version
  const opened = shown.later.pages
  // the visitor came back to a list whose first page changed meanwhile
  const isBack = useRef(!isCurrent)

  async function load() {
    const thisLoad = ++lastLoad.current

    // the browser scrolls to where they were once the list is drawn. before that nothing is in view
    if (isBack.current) {
      isBack.current = false
      await nextFrame()
    }

    const wanted = { pageCount: askedCount.current, ids: matchesInView(listElement.current) }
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

    const isAskedFor = askedCount.current > 0

    askedCount.current = Math.min(askedCount.current, opened.length)
    pressCount.current = shown.showMoreCount

    // the new first page can take the place of the one before it, but not of a longer list
    if (opened.length === 0 && !isCurrent) {
      show(alone(first))
    }

    setHasFailed(isAskedFor || opened.length > 0)
  }

  function show(later: LaterPages<Match>) {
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
    void load()
  }

  const follow = useEffectEvent(() => {
    if (!isCurrent || askedCount.current > opened.length) {
      void load()

      return
    }

    // back to the matches shown, so a load that began in between is for nothing
    lastLoad.current += 1
    setHasFailed(false)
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
