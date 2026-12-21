import type { ReactNode } from 'react'
import { statLabel } from '../../../player/player-styles'
import { formatDamage } from '../../match-format'
import { damageTextColour, slotColour } from '../../match-styles'
import { weaponImageUrl } from '../../modules/weapon-image'
import { MoveChips } from '../moments/MoveChips'
import type { PlayerNumbers } from './match-numbers'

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

// each KO as the damage the stock went at
export function KosFigure({ numbers, most }: OwnFigureProps) {
  const { kos } = numbers

  return (
    <Figure label="KOs">
      <Big isMost={kos.length === most}>{kos.length}</Big>
      <span className={`${under} flex-nowrap! items-start! gap-x-1.5!`}>
        {kos.length > 0 ? 'at' : null}
        <span className="flex flex-wrap gap-y-1.5">
          {kos.map((ko) => (
            <span
              key={`${ko.victim}-${ko.timeMs}`}
              className="px-1.5 text-base leading-5 font-bold"
              style={{ color: damageTextColour(ko.damage) }}
            >
              {formatDamage(ko.damage)}
            </span>
          ))}
        </span>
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

export function BestFigure({ numbers, most }: OwnFigureProps) {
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
      <span className="block max-lg:flex max-lg:items-center max-lg:gap-3">
        <Big isMost={best.damage === most}>{formatDamage(best.damage)}</Big>
        <span className="mt-2.5 block min-w-0 max-lg:mt-0">
          <MoveChips hits={best.opening.hits} attacker={slot} />
        </span>
      </span>
    </Figure>
  )
}
