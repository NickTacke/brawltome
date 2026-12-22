import { useState } from 'react'
import { getMoreMatches } from '../../../server/replays'
import type { ListName, MatchList, Queue } from '../matches-model'
import { joinPages, withNextPage } from './match-pages'

export type MatchPages = { list: MatchList; isLoading: boolean; hasFailed: boolean; showMore: () => void }

type Input = { name: ListName; first: MatchList; queue: Queue | undefined }

export function useMatchPages({ name, first, queue }: Input): MatchPages {
  // every match seen once Show more is used; a reload while an upload is read brings a new first page and keeps these
  const [kept, setKept] = useState<MatchList | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  const list = joinPages(first, kept)

  async function loadNext(cursor: string) {
    setIsLoading(true)
    setHasFailed(false)

    const next = await getMoreMatches({ data: { list: name, cursor, queue } }).catch(() => null)

    setIsLoading(false)
    setHasFailed(next === null)

    if (next) {
      setKept(withNextPage(list, next))
    }
  }

  function showMore() {
    if (list.nextCursor && !isLoading) {
      void loadNext(list.nextCursor)
    }
  }

  return { list, isLoading, hasFailed, showMore }
}
