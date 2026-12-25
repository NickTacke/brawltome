import { WeaponIcon } from '../WeaponIcon'
import { weaponIconUrl } from '../weapon-icon'
import { weaponLabel } from '../weapon-label'

// an item without an icon shows its name
export function WeaponMark({ weapon }: { weapon: string }) {
  if (!weaponIconUrl(weapon)) {
    return <span className="text-soft">{weaponLabel(weapon).toLowerCase()}</span>
  }

  return <WeaponIcon weapon={weapon} className="size-4" />
}
