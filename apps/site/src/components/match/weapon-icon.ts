import { weaponLabel } from './weapon-label'

// weapons with an icon in public/images/weapons, by the game's names
const iconNames: Record<string, string> = {
  Sword: 'Sword',
  Hammer: 'Hammer',
  Pistol: 'Blasters',
  RocketLance: 'Lance',
  Spear: 'Spear',
  Katar: 'Katars',
  Axe: 'Axe',
  Bow: 'Bow',
  Fists: 'Gauntlets',
  Scythe: 'Scythe',
  Cannon: 'Cannon',
  Orb: 'Orb',
  Greatsword: 'Greatsword',
  Boots: 'Boots',
  Chakram: 'Chakrams',
  Unarmed: 'Unarmed',
}

// the weapon a move is named with, as in `Rocket Lance side light`. null for a move that names none
export function weaponOfMove(move: string): string | null {
  const said = move.toLowerCase()

  return Object.keys(iconNames).find((weapon) => said.startsWith(`${weaponLabel(weapon).toLowerCase()} `)) ?? null
}

// gadgets with an icon in public/images/weapons/gadgets, by the game's names
const gadgetIcons: ReadonlySet<string> = new Set([
  'BouncyBomb',
  'BubbleBomb',
  'HomingBoomerang',
  'ProxMine',
  'SpawnBotFlyby',
  'SpikeBall',
  'StickyBomb',
])

// a thrown weapon hits as ThrowAxe, ThrowLance and so on
const thrownNames: Record<string, string> = { Lance: 'RocketLance' }

export function weaponIconName(weapon: string): string | null {
  const thrown = weapon.startsWith('Throw') ? weapon.slice('Throw'.length) : null
  const base = thrown === null ? weapon : (thrownNames[thrown] ?? thrown)

  return iconNames[base] ?? null
}

export function weaponIconUrl(weapon: string): string | null {
  if (gadgetIcons.has(weapon)) {
    return `/images/weapons/gadgets/${weapon}.svg`
  }

  const name = weaponIconName(weapon)

  return name === null ? null : `/images/weapons/${name}.svg`
}

// a bomb, a mine or the like, which nobody holds as a weapon
export function isGadget(weapon: string): boolean {
  return weapon !== '' && weaponIconName(weapon) === null
}

// the picture of every weapon a player can hold, by the game's name; unarmed has none to hold. the replay shows them on
// top of a map, which may be as white as the icons, so these stand on a dark plate
export const heldWeaponPictureUrls: Record<string, string> = Object.fromEntries(
  Object.entries(iconNames)
    .filter(([weapon]) => weapon !== 'Unarmed')
    .map(([weapon, icon]) => [weapon, `/images/weapons/badges/${icon}.svg`]),
)
