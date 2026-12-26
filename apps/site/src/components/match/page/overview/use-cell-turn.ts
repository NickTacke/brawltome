import { useCallback, useState } from 'react'
import type { Clip } from '../clips/clip'
import type { FilmCell } from './film-cell'

type CellTurn = {
  // which cell's moment is on; null when none has one
  active: number | null
  clip: Clip | null
  // the cell the pointer is on has its moment played, and none lets them take turns again
  point: (index: number | null) => void
  goOn: () => void
}

// which of the film's moments is playing: the one that is pointed at in the strip, else the one the board asked for,
// else each in turn, the next when one ends
export function useCellTurn(cells: FilmCell[], asked: number | null): CellTurn {
  const [kept, setKept] = useState(cells)
  const [turn, setTurn] = useState(0)
  const [pointed, setPointed] = useState<number | null>(null)
  const goOn = useCallback(() => setTurn((now) => now + 1), [])

  if (cells !== kept) {
    setKept(cells)
    setTurn(0)
    setPointed(null)
  }

  // cells that share a clip take one turn, or it would play again right after itself
  const playable = cells.flatMap(({ clip }, index) =>
    clip && cells.findIndex((cell) => cell.clip === clip) === index ? index : [],
  )

  const inTurn = playable[turn % Math.max(playable.length, 1)] ?? null
  const wanted = [pointed, asked].find((index) => index !== null && cells[index]?.clip)
  const active = wanted ?? inTurn

  return { active, clip: active === null ? null : (cells[active]?.clip ?? null), point: setPointed, goOn }
}
