import type { RefObject } from 'react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { MatchList } from '../matches-model'
import { holdLine } from './hold-line'
import type { FirstPage, LaterPages } from './match-pages'
import { joinPages, openPages, versionOf } from './match-pages'

export type MatchPages = { list: MatchList; isLoading: boolean; hasFailed: boolean; showMore: () => void }

type Shown = { first: FirstPage; later: LaterPages }

export type LoadPage = (cursor: string) => Promise<MatchList>

// the first page reloads while an upload is read. once it brings other matches, the pages after it are read again, and
// until they are there the list stays as it was: a shorter one would move what the visitor is looking at
export function useMatchPages(
  first: FirstPage,
  loadPage: LoadPage,
  listElement: RefObject<HTMLElement | null>,
): MatchPages {
  const [shown, setShown] = useState<Shown | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  // how many pages after the first the visitor asked for
  const wanted = useRef(0)
  const lastLoad = useRef(0)

  const version = versionOf(first)
  const isCurrent = shown?.later.version === version
  const opened = shown?.later.pages ?? []

  async function load() {
    const thisLoad = ++lastLoad.current
    const later = await openPages(first, isCurrent ? opened : [], wanted.current, loadPage).catch(() => null)

    // a newer first page or another press took over
    if (thisLoad !== lastLoad.current) {
      return
    }

    setIsLoading(false)
    setHasFailed(later === null)

    if (later) {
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

  const readAgain = useEffectEvent((firstVersion: string) => {
    if (wanted.current > 0 && firstVersion !== shown?.later.version) {
      void load()
    }
  })

  useEffect(() => readAgain(version), [version])

  const list = shown ? joinPages(isCurrent ? first : shown.first, opened) : first

  return { list, isLoading, hasFailed, showMore }
}
