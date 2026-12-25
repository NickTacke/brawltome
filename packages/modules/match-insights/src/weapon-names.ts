// everything else a player can hold, like a thrown bomb or a mine, is an item
const realWeapons = new Set([
  'Sword',
  'Hammer',
  'Pistol',
  'RocketLance',
  'Spear',
  'Katar',
  'Axe',
  'Bow',
  'Fists',
  'Scythe',
  'Cannon',
  'Orb',
  'Greatsword',
  'Boots',
  'Chakram',
  'Unarmed',
])

export function isRealWeapon(weapon: string): boolean {
  return realWeapons.has(weapon)
}
