import { useEffect, useRef } from 'react'
import type { RowKey } from './board-row'
import { rowElementId } from './board-row'

function showRow(key: RowKey): boolean {
  const row = document.getElementById(rowElementId(key))

  row?.scrollIntoView({ block: 'center' })

  return row !== null
}

type ShownBoard = {
  board: unknown
  // a skeleton stands in for the rows
  isLoading: boolean
  // the row the address marks
  found: RowKey | undefined
}

// scrolls to a row now, or once the page it is on has loaded. only for a row the reader just picked, so going back or
// reloading keeps the place they had scrolled to
export function useShowRow({ board, isLoading, found }: ShownBoard) {
  const awaited = useRef<RowKey | null>(null)

  useEffect(() => {
    const isAwaited = found !== undefined && awaited.current === found

    if (isAwaited && !isLoading && showRow(found)) {
      awaited.current = null
    }
  }, [board, isLoading, found])

  return (key: RowKey) => {
    awaited.current = showRow(key) ? null : key
  }
}
