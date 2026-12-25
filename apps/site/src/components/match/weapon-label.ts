import { weaponLabel as sharedWeaponLabel } from '@brawltome/contracts/match-insights-rules'

// the names players know the gadgets by; the insights still use the game's own
const gadgetLabels: Record<string, string> = {
  ProxMine: 'Mine',
  HomingBoomerang: 'Boomerang',
  SpawnBotFlyby: 'Sidekick',
}

export function weaponLabel(weapon: string): string {
  return gadgetLabels[weapon] ?? sharedWeaponLabel(weapon)
}
