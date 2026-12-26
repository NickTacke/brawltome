// a film's progress line is cut in one piece per clip: the ones played are full, the one playing fills, the rest wait
export type PieceState = 'played' | 'playing' | 'waiting'

export type Piece = { place: number; state: PieceState }

function stateOf(place: number, active: number | null): PieceState {
  if (active === null || place > active) {
    return 'waiting'
  }

  return place === active ? 'playing' : 'played'
}

export function piecesOf(count: number, active: number | null): Piece[] {
  return Array.from({ length: Math.max(count, 1) }, (_, place) => ({ place, state: stateOf(place, active) }))
}

// which clip is on after so many have ended, when they take turns
export function inTurn(count: number, ended: number): number {
  return ended % Math.max(count, 1)
}
