import type { WeaponRow } from '@brawltome/contracts'
import { formatClock, formatDamage } from '../match-format'
import { WeaponIcon } from '../WeaponIcon'

export function WeaponFigure({ weapon }: { weapon: WeaponRow }) {
  return (
    <div className="flex min-w-0 items-center gap-2" title={`${weapon.label}, held ${formatClock(weapon.heldMs)}`}>
      <WeaponIcon weapon={weapon.weapon} className="size-8" isDecorative />
      <div className="min-w-0 leading-tight">
        <div className="font-bold tracking-tight text-strong tabular-nums">{formatDamage(weapon.damage)}</div>
        <div className="text-xs text-soft tabular-nums">{formatClock(weapon.heldMs)}</div>
      </div>
    </div>
  )
}
