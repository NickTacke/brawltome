export type LegendReference = {
  legendId: number
  legendNameKey: string
  bioName: string
  weaponOne: string
  weaponTwo: string
}

type LegendReferenceIndex = {
  getById: (id: number) => LegendReference | undefined
  getByKey: (key: string) => LegendReference | undefined
}

// must match the V0 API's legend_name_key exactly
// Qinghua's 'qinghua & baobao' already comes out of the default slug
const LEGEND_SLUG_OVERRIDES: Record<number, string> = { 17: 'redraptor' }

const WEAPON_NAME_MAP: Record<string, string> = {
  Fists: 'Gauntlets',
  Pistol: 'Blasters',
  Katar: 'Katars',
  RocketLance: 'Lance',
  Chakram: 'Chakrams',
}

export function createLegendReferenceIndex(records: LegendReference[]): LegendReferenceIndex {
  const byId = new Map(records.map((record) => [record.legendId, record]))
  const byKey = new Map(records.map((record) => [record.legendNameKey, record]))

  return {
    getById: (id) => byId.get(id),
    getByKey: (key) => byKey.get(key),
  }
}

export function legendSlug(legendId: number, legendName: string): string {
  return (
    LEGEND_SLUG_OVERRIDES[legendId] ??
    legendName
      .normalize('NFD')
      .replaceAll(/\p{Diacritic}/gu, '')
      .toLowerCase()
  )
}

// the game data has names in capitals: 'WU SHANG' → 'Wu Shang'
export function readableLegendName(legendName: string): string {
  const words = legendName.toLowerCase().split(' ')

  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
}

export function normalizeWeaponName(name: string): string {
  return WEAPON_NAME_MAP[name] ?? name
}

export function legendAvatarUrl(legendNameKey: string): string {
  return `/images/legends/avatars/${encodeURIComponent(legendNameKey)}.png`
}
