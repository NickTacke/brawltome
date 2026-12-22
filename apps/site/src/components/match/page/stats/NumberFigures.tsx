import type { ReactNode } from 'react'
import { statLabel } from '../../../player/player-styles'
import { formatDamage, momentClock } from '../../match-format'
import { slotColour } from '../../match-styles'
import type { Clip } from '../clips/clip'
import { clipOfKo, clipOfOpening, clipOfString } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import type { MatchStory } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import { cardPress } from './mark-look'
import type { PlayerNumbers } from './match-numbers'

type FigureProps = { label: string; className?: string; children: ReactNode }

// one number of a player. on a phone the columns have no heads, so each has its name over it
function Figure({ label, className = '', children }: FigureProps) {
  return (
    <div className={`min-w-0 ${className}`}>
      <span className={`mb-1 block truncate sm:hidden ${statLabel}`}>{label}</span>
      {children}
    </div>
  )
}

function Big({ isMost, children }: { isMost: boolean; children: ReactNode }) {
  return (
    <span
      className={`block text-2xl leading-none font-bold tracking-tight tabular-nums ${isMost ? 'text-strong' : 'text-soft'}`}
    >
      {children}
    </span>
  )
}

// most is the highest of all players, which stands out
type OwnFigureProps = { numbers: PlayerNumbers; most: number }

// the bar is as long as the damage beside the most of the match, and leaves the most its number's room
export function DamageBar({ numbers, most }: OwnFigureProps) {
  const { damage, slot } = numbers
  const share = damage / Math.max(most, 1)

  return (
    <span className="flex items-center gap-2.5">
      <span
        className="h-3 rounded-r-[3px]"
        style={{ width: `calc((100% - 3.75rem) * ${share})`, background: slotColour(slot) }}
      />
      <Big isMost={damage === most}>{formatDamage(damage)}</Big>
    </span>
  )
}

// a number of moments, which plays them
function CountFigure({ label, clips, most }: { label: string; clips: Clip[]; most: number }) {
  const mark = useClipMarks()
  const number = <Big isMost={clips.length === most}>{clips.length}</Big>

  if (clips.length === 0) {
    return <Figure label={label}>{number}</Figure>
  }

  return (
    <Figure label={label}>
      <button
        type="button"
        aria-label={`${label}: ${clips.length}`}
        className={`-m-2 block p-2 transition-[background-color] duration-100 hover:bg-white/[0.06] ${cardPress}`}
        {...mark(clips)}
      >
        {number}
      </button>
    </Figure>
  )
}

type PlayedFigureProps = OwnFigureProps & { story: MatchStory }

export function KosFigure({ numbers, most, story }: PlayedFigureProps) {
  return <CountFigure label="KOs" clips={numbers.kos.map((ko) => clipOfKo(story, ko))} most={most} />
}

export function OpeningsFigure({ numbers, most, story }: PlayedFigureProps) {
  const clips = numbers.openings.map((opening) => clipOfOpening(story, opening))

  return <CountFigure label="Openings" clips={clips} most={most} />
}

export function AccuracyFigure({ numbers: { accuracy }, most }: OwnFigureProps) {
  return (
    <Figure label="Accuracy">
      <Big isMost={accuracy === most}>{Math.round(accuracy * 100)}%</Big>
    </Figure>
  )
}

// what fits on a player's line; the mini player shows the whole string
const mostChips = 3

export function BestFigure({ numbers, most, story }: PlayedFigureProps) {
  const mark = useClipMarks()
  const { best, slot } = numbers
  const clip = best && clipOfString(story, best)

  if (!clip) {
    return (
      <Figure label="Best string" className="max-sm:col-span-3">
        <Big isMost={false}>–</Big>
      </Figure>
    )
  }

  return (
    <Figure label="Best string" className="max-sm:col-span-3">
      <button
        type="button"
        aria-label={`Best string, ${formatDamage(clip.damage)} at ${momentClock(clip.startMs)}`}
        className={`-m-2 flex max-w-[calc(100%+1rem)] items-center gap-3 p-2 text-left transition-[background-color] duration-100 hover:bg-white/[0.06] ${cardPress}`}
        {...mark([clip])}
      >
        <Big isMost={clip.damage === most}>{formatDamage(clip.damage)}</Big>
        <span className="flex min-w-0 items-center gap-1.5">
          <MoveChips hits={clip.hits.slice(0, mostChips)} attacker={slot} look="small" />
          {clip.hits.length > mostChips ? (
            <span className="text-sm font-semibold text-soft">+{clip.hits.length - mostChips}</span>
          ) : null}
        </span>
      </button>
    </Figure>
  )
}
