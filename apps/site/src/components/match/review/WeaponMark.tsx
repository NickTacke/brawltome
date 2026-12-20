import { weaponIconName } from '../weapon-icon'
import { weaponLabel } from '../weapon-label'

// items and gadgets have no picture, so they show their name
export function WeaponMark({ weapon }: { weapon: string }) {
  const icon = weaponIconName(weapon)

  if (!icon) {
    return <span className="text-soft">{weaponLabel(weapon).toLowerCase()}</span>
  }

  return <img src={`/images/weapons/${icon}.svg`} alt={weaponLabel(weapon)} className="size-4 object-contain" />
}
