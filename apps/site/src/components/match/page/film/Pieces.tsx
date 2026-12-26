import type { RefObject } from 'react'
import type { PieceState } from './film-pieces'
import { piecesOf } from './film-pieces'

type PiecesProps = {
  count: number
  // which clip is playing; null before one is
  active: number | null
  pieceRef: RefObject<HTMLElement | null>
  className?: string
}

const fills: Record<PieceState, string> = { played: 'scale-x-100', playing: 'scale-x-0', waiting: 'scale-x-0' }

// the film's progress line, in one piece per clip: how far the one playing is, and which of them it is
export function Pieces({ count, active, pieceRef, className = '' }: PiecesProps) {
  return (
    <span className={`flex h-[3px] gap-0.5 ${className}`}>
      {piecesOf(count, active).map(({ place, state }) => (
        <span key={place} className="min-w-0 flex-1 bg-white/15">
          {/* a piece that changes is a new one, so what the film wrote on the old one goes with it */}
          <span
            key={state}
            ref={state === 'playing' ? pieceRef : undefined}
            className={`block h-full origin-left bg-strong/85 ${fills[state]}`}
          />
        </span>
      ))}
    </span>
  )
}
