import { weaponIconName } from '../weapon-icon'

export function weaponImageUrl(weapon: string): string {
  return `/images/weapons/${weaponIconName(weapon) ?? 'Unarmed'}.svg`
}
