import type { RefObject } from 'react'
import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { MatchList } from '../matches-model'
import { holdLine } from './hold-line'
import type { FirstPage, LaterPages } from './match-pages'
import { joinPages, openPages, versionOf } from './match-pages'

export type MatchPages = { list: MatchList; isLoading: boolean; hasFailed: boolean; showMore: () => void }

type Shown = { first: FirstPage; later: LaterPages }

export type LoadPage = (cursor: string) => Promise<MatchList>

function firstAlone(first: FirstPage): Shown {
  return { first, later: { version: versionOf(first), pages: [] } }
}

// the first page reloads while an upload is read. once it brings other matches, the pages after it are read again, up
// to the last match shown, and until they are there the list stays as it was: a shorter one would move what the visitor
// is looking at
export function useMatchPages(
  first: FirstPage,
  loadPage: LoadPage,
  listElement: RefObject<HTMLElement | null>,
): MatchPages {
  const [shown, setShown] = useState<Shown>(() => firstAlone(first))
  const [isLoading, setIsLoading] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  // how many pages after the first the visitor asked for
  const wanted = useRef(0)
  const lastLoad = useRef(0)

  const version = versionOf(first)
  const isCurrent = shown.later.version === version
  const opened = shown.later.pages
  const list = joinPages(isCurrent ? first : shown.first, opened)

  async function load() {
    const thisLoad = ++lastLoad.current
    const wantedPages = { pageCount: wanted.current, lastId: isCurrent ? undefined : list.matches.at(-1)?.id }
    const later = await openPages(first, isCurrent ? opened : [], wantedPages, loadPage).catch(() => null)

    // a newer first page or another press took over
    if (thisLoad !== lastLoad.current) {
      return
    }

    setIsLoading(false)
    setHasFailed(later === null)

    if (later) {
      wanted.current = later.pages.length
      holdLine(listElement.current, () => setShown({ first, later }))
    } else {
      wanted.current = opened.length
    }
  }

  function showMore() {
    if (isLoading) {
      return
    }

    wanted.current = opened.length + 1
    setIsLoading(true)
    setHasFailed(false)
    void load()
  }

  const follow = useEffectEvent((firstVersion: string) => {
    if (firstVersion === shown.later.version) {
      return
    }

    // at the top of the page the newest matches are to be seen, and there is nothing further down to keep
    if (wanted.current === 0 && window.scrollY === 0) {
      setShown(firstAlone(first))

      return
    }

    void load()
  })

  // before the browser paints, so new matches never come a frame late
  useLayoutEffect(() => follow(version), [version])

  return { list, isLoading, hasFailed, showMore }
}
