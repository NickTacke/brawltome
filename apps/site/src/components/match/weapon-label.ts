// the names players know the weapons by, where the game's own name differs
const weaponLabels: Record<string, string> = {
  Pistol: 'Blasters',
  Fists: 'Gauntlets',
  RocketLance: 'Rocket Lance',
  Katar: 'Katars',
  Chakram: 'Chakrams',
  Unarmed: 'Unarmed',
  ProxMine: 'Mine',
  HomingBoomerang: 'Boomerang',
  SpawnBotFlyby: 'Sidekick',
}

export function weaponLabel(weapon: string): string {
  return weaponLabels[weapon] ?? weapon.replaceAll(/([a-z])([A-Z])/g, '$1 $2')
}
