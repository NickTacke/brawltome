import type { ReactNode } from 'react'
import { statLabel } from '../../../player/player-styles'
import { formatDamage, momentClock } from '../../match-format'
import { damageTextColour, slotColour } from '../../match-styles'
import { weaponImageUrl } from '../../modules/weapon-image'
import type { Clip } from '../clips/clip'
import { clipOfKo, clipOfOpening } from '../clips/clip'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import type { MatchStory, StoryKo } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import { cardPress, markPress } from './mark-look'
import type { BestString, PlayerNumbers } from './match-numbers'

const under =
  'mt-2.5 flex flex-wrap max-lg:hidden items-center gap-x-3 gap-y-1 text-[0.8125rem] leading-5 text-soft tabular-nums'

type FigureProps = { label: string; className?: string; children: ReactNode }

// one number of a player. on a phone the columns have no heads, so each has its name over it, and only the number is left
function Figure({ label, className = '', children }: FigureProps) {
  return (
    <div className={`min-w-0 ${className}`}>
      <span className={`mb-1.5 block truncate lg:hidden ${statLabel}`}>{label}</span>
      {children}
    </div>
  )
}

function Big({ isMost, children }: { isMost: boolean; children: ReactNode }) {
  return (
    <span
      className={`text-4xl leading-none font-bold tracking-tight tabular-nums max-lg:text-2xl ${isMost ? 'text-strong' : 'text-soft'}`}
    >
      {children}
    </span>
  )
}

// most is the highest of all players, which stands out
type OwnFigureProps = { numbers: PlayerNumbers; most: number }

// the line is as long as the damage beside the most of the match, in one piece for each weapon
export function DamageFigure({ numbers, most }: OwnFigureProps) {
  const { damage, weapons, slot } = numbers

  return (
    <Figure label="Damage">
      <Big isMost={damage === most}>{formatDamage(damage)}</Big>
      <span className="mt-3 flex h-1 gap-0.5" style={{ width: `${(damage / Math.max(most, 1)) * 100}%` }}>
        {weapons.map((weapon) => (
          <span
            key={weapon.weapon}
            className="h-full min-w-0.5"
            style={{ background: slotColour(slot), flexGrow: weapon.damage, flexBasis: 0 }}
          />
        ))}
      </span>
      <span className={under}>
        {weapons.map((weapon) => (
          <span key={weapon.weapon} className="flex items-center gap-1.5">
            <img src={weaponImageUrl(weapon.weapon)} alt={weapon.label} className="size-5 object-contain" />
            <span className="font-semibold text-text">{formatDamage(weapon.damage)}</span>
          </span>
        ))}
      </span>
    </Figure>
  )
}

type PlayedFigureProps = OwnFigureProps & { story: MatchStory }

type KoMarksProps = { kos: StoryKo[]; story: MatchStory }

// the damage each stock went at stands for the KO
function KoMarks({ kos, story }: KoMarksProps) {
  const mark = useClipMarks()

  return (
    <span
      role="toolbar"
      tabIndex={-1}
      aria-label="KOs"
      onKeyDown={walkMarks}
      className="flex flex-wrap gap-y-1.5 outline-none"
    >
      {kos.map((ko, index) => (
        <button
          key={`${ko.victim}-${ko.timeMs}`}
          type="button"
          tabIndex={index === 0 ? 0 : -1}
          aria-label={`KO at ${formatDamage(ko.damage)}, ${momentClock(ko.timeMs)}`}
          className={`-my-1 rounded px-1.5 py-1 text-base leading-5 font-bold hover:bg-white/[0.07] ${markPress}`}
          style={{ color: damageTextColour(ko.damage) }}
          {...mark([clipOfKo(story, ko)])}
        >
          {formatDamage(ko.damage)}
        </button>
      ))}
    </span>
  )
}

export function KosFigure({ numbers, most, story }: PlayedFigureProps) {
  const { kos } = numbers

  return (
    <Figure label="KOs">
      <Big isMost={kos.length === most}>{kos.length}</Big>
      <span className={`${under} flex-nowrap! items-start! gap-x-1.5!`}>
        {kos.length > 0 ? 'at' : null}
        <KoMarks kos={kos} story={story} />
      </span>
    </Figure>
  )
}

export function OpeningsFigure({ numbers, most }: OwnFigureProps) {
  return (
    <Figure label="Openings">
      <Big isMost={numbers.openings.length === most}>{numbers.openings.length}</Big>
      <span className={under}>{formatDamage(numbers.perOpening)} damage each</span>
    </Figure>
  )
}

export function AccuracyFigure({ numbers, most }: OwnFigureProps) {
  const { accuracy, landed, swings } = numbers

  return (
    <Figure label="Accuracy">
      <Big isMost={accuracy === most}>{Math.round(accuracy * 100)}%</Big>
      <span className={under}>
        {landed} of {swings} landed
      </span>
    </Figure>
  )
}

export function clipOfBest(story: MatchStory, { opening, targets, hits, damage }: BestString): Clip {
  const clip = clipOfOpening(story, opening)
  const lastHitMs = opening.startMs + (hits.at(-1)?.offsetMs ?? 0)

  return {
    ...clip,
    endMs: Math.max(clip.endMs, lastHitMs),
    slots: [opening.attacker, ...targets],
    hits,
    damage,
  }
}

export function BestFigure({ numbers, most, story }: PlayedFigureProps) {
  const mark = useClipMarks()
  const { best, slot } = numbers

  if (!best) {
    return (
      <Figure label="Best string" className="max-lg:col-span-4">
        <Big isMost={false}>–</Big>
      </Figure>
    )
  }

  return (
    <Figure label="Best string" className="max-lg:col-span-4">
      <button
        type="button"
        aria-label={`Best string, ${formatDamage(best.damage)} at ${momentClock(best.opening.startMs)}`}
        className={`group block max-w-full text-left max-lg:flex max-lg:items-center max-lg:gap-3 ${cardPress}`}
        {...mark([clipOfBest(story, best)])}
      >
        <Big isMost={best.damage === most}>{formatDamage(best.damage)}</Big>
        <span className="mt-2.5 block min-w-0 transition-[filter] duration-100 group-hover:brightness-125 max-lg:mt-0">
          <MoveChips hits={best.hits} attacker={slot} />
        </span>
      </button>
    </Figure>
  )
}
