// a bare string, not a union: BMG owns the list and a union would drift from it
// compare against constants from game files, not hardcoded strings
export type WeaponName = string

export type Legend = {
  heroId: number
  heroName: string
  displayName: string
  strength: number
  dexterity: number
  weight: number
  speed: number
  weaponOne: WeaponName
  weaponTwo: WeaponName
  isActive: boolean
  isBeta: boolean
}

export type LevelMeta = {
  levelId: number
  levelName: string
  displayName: string
  devOnly: boolean
  testLevel: boolean
  fileName: string | null
}

export type Skin = {
  readonly skinId: number
  readonly skinName: string
  readonly legendId: number
  readonly isCrossover: boolean
  readonly displayName: string | null
  readonly imageUrl: string | null
}

export type CatalogDiagnostic = {
  code: 'unknown_legend' | 'unknown_skin' | 'skin_legend_mismatch'
  legendId: number
  skinId: number
}

export type PlayerAppearance = {
  kind: 'legend' | 'crossover'
  legendId: number
  skinId: number
  name: string
  imageUrl: string | null
  fallbackImageUrl: string | null
  diagnostic: CatalogDiagnostic | null
}
