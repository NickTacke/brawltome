// weapons with an icon in public/images/weapons, by the game's names; items and gadgets have none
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

// a thrown weapon hits as ThrowAxe, ThrowLance and so on
const thrownNames: Record<string, string> = { Lance: 'RocketLance' }

export function weaponIconName(weapon: string): string | null {
  const thrown = weapon.startsWith('Throw') ? weapon.slice('Throw'.length) : null
  const base = thrown === null ? weapon : (thrownNames[thrown] ?? thrown)

  return iconNames[base] ?? null
}
