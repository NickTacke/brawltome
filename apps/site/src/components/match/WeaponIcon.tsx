import { weaponIconUrl } from './weapon-icon'
import { weaponLabel } from './weapon-label'

type WeaponIconProps = {
  // the game's own name of a weapon or gadget
  weapon: string
  // the size
  className: string
  // when the name stands beside it
  isDecorative?: boolean
}

// nothing for a thing the site has no icon of
export function WeaponIcon({ weapon, className, isDecorative = false }: WeaponIconProps) {
  const url = weaponIconUrl(weapon)

  if (!url) {
    return null
  }

  return (
    <img src={url} alt={isDecorative ? '' : weaponLabel(weapon)} className={`shrink-0 object-contain ${className}`} />
  )
}
