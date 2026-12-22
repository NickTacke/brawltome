import { formatDamage } from '../../match-format'
import type { Clip } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import { chipColour, markPress, missColour } from '../stats/mark-look'
import type { UsedMove } from './used-moves'

type MoveMarkProps = { move: UsedMove; slot: number; clips: Clip[] }

// a move as a chip that carries its own numbers: filled as far as it landed, with how often of how many tries and the
// damage it did. it plays the openings it was part of
export function MoveMark({ move, slot, clips }: MoveMarkProps) {
  const mark = useClipMarks()
  const { hit, uses, landed, damage, kos } = move

  const said = [
    `${hit.code}, landed ${landed} of ${uses}`,
    `${formatDamage(damage)} damage`,
    kos > 0 ? `${kos} KO` : '',
  ]

  return (
    <button
      type="button"
      disabled={clips.length === 0}
      aria-label={said.filter(Boolean).join(', ')}
      className={`relative flex h-8 items-center gap-2 overflow-hidden px-2.5 text-sm leading-none disabled:cursor-default max-lg:h-9 ${markPress}`}
      style={{ background: missColour }}
      {...mark(clips)}
    >
      <span
        className="absolute inset-y-0 left-0"
        style={{ width: `${(landed / Math.max(uses, 1)) * 100}%`, background: chipColour(slot) }}
      />
      <span className="relative font-semibold text-strong">{hit.code}</span>
      <span className="relative text-strong tabular-nums">
        {landed}
        <span className="text-text/70">/{uses}</span>
      </span>
      {damage > 0 ? (
        <span className="relative font-semibold text-strong tabular-nums">{formatDamage(damage)}</span>
      ) : null}
      {kos > 0 ? <span className="relative text-xs font-bold text-strong">{kos > 1 ? `${kos} KO` : 'KO'}</span> : null}
    </button>
  )
}
