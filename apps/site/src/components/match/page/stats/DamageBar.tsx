import type { CSSProperties } from 'react'
import { formatDamage, momentClock } from '../../match-format'
import { slotColour } from '../../match-styles'
import type { Clip } from '../clips/clip'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import { markPress } from './mark-look'
import type { PlayerNumbers } from './match-numbers'

// as wide as its damage beside the most of the match, in what a player's block leaves the bar
export function barWidth(damage: number, most: number): string {
  return `calc((100cqw - var(--bar-room)) * ${damage / Math.max(most, 1)})`
}

type PieceProps = { clip: Clip; colour: string; isTabStop: boolean }

// one opening, as wide as its damage. the one pointed at stands out from the rest of its bar
function Piece({ clip, colour, isTabStop }: PieceProps) {
  const mark = useClipMarks()

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={`${momentClock(clip.startMs)}, ${formatDamage(clip.damage)} damage${clip.ko ? ', KO' : ''}`}
      className={`group/piece flex h-7 min-w-[3px] items-center ${markPress}`}
      style={{ flex: `${clip.damage} 0 0` }}
      {...mark([clip])}
    >
      <span
        className="mr-px block h-4 min-w-px flex-1 transition-opacity duration-100 group-first/piece:rounded-l-[3px] group-last/piece:rounded-r-[3px] group-hover/bar:opacity-45 group-hover/piece:opacity-100 group-focus-visible/piece:opacity-100"
        style={{ background: colour }}
      />
    </button>
  )
}

type DamageBarProps = { name: string; numbers: PlayerNumbers; clips: Clip[]; most: number; className?: string }

// a player's damage as the openings it came from, the biggest first
export function DamageBar({ name, numbers, clips, most, className = '' }: DamageBarProps) {
  const mark = useClipMarks()
  const { damage, slot } = numbers
  const colour = slotColour(slot)
  const width: CSSProperties = { width: barWidth(damage, most) }

  return (
    <div className={`flex min-w-0 items-center ${className}`}>
      <div className="relative flex-none" style={width}>
        <div
          role="toolbar"
          tabIndex={-1}
          aria-label={`${name}, openings by damage`}
          onKeyDown={walkMarks}
          className="group/bar flex outline-none"
        >
          {clips.map((clip, index) => (
            <Piece key={clip.key} clip={clip} colour={colour} isTabStop={index === 0} />
          ))}
        </div>
        {/* a finger can't pick one piece, so its tap plays them all from the biggest */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          className="absolute inset-0 hidden pointer-coarse:block"
          {...mark(clips)}
        />
      </div>
      <span
        className={`ml-2 w-[3.25rem] flex-none text-2xl leading-none font-bold tracking-tight tabular-nums ${damage === most ? 'text-strong' : 'text-soft'}`}
      >
        {formatDamage(damage)}
      </span>
    </div>
  )
}
