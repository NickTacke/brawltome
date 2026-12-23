export const CAREER_FRESHNESS_SECONDS = 12 * 60 * 60
export const CAREER_FRESHNESS_MS = CAREER_FRESHNESS_SECONDS * 1_000

export type CareerFreshness = 'fresh' | 'stale' | 'unavailable'
export type CareerSnapshotSource = 'v0-player-snapshot' | 'legacy-v2'

export type CareerLegendSnapshot = {
  legendId: number
  legendNameKey: string
  xp: number
  level: number
  xpPercentage: number
  games: number
  wins: number
  matchTime: number
  kos: number
  falls: number
  suicides: number
  teamKos: number
  damageDealt: string
  damageTaken: string
  unarmed: { damage: string; kos: number }
  thrownItem: { damage: string; kos: number }
  gadgets: { damage: string; kos: number }
  weaponOne: { damage: string; kos: number; heldTime: number }
  weaponTwo: { damage: string; kos: number; heldTime: number }
}

export type CareerWeaponSnapshot = {
  weapon: string
  heldTime: number
  damage: string
  kos: number
}

export type V0CareerSnapshot = {
  brawlhallaId: number
  name: string
  guild: { guildId: number; guildName: string } | null
  account: { xp: number; level: number; xpPercentage: number }
  combat: {
    games: number
    wins: number
    matchTime: number
    damageBomb: string
    damageMine: string
    damageSpikeball: string
    damageSidekick: string
    snowballHits: number
    bombKos: number
    mineKos: number
    spikeballKos: number
    sidekickKos: number
    snowballKos: number
  }
  legends: CareerLegendSnapshot[]
  weapons: CareerWeaponSnapshot[]
}

export type CareerSnapshot = Omit<V0CareerSnapshot, 'brawlhallaId' | 'name'>
export type CareerPlayerProfile = {
  brawlhallaId: number
  checkedAt: Date
  lastSuccessAt: Date | null
  snapshotSource: CareerSnapshotSource | null
  freshness: CareerFreshness
  freshForSeconds: typeof CAREER_FRESHNESS_SECONDS
  snapshot: CareerSnapshot | null
}

export interface CareerPlayerQueries {
  byId(brawlhallaId: number): Promise<CareerPlayerProfile | null>
}

export function careerFreshness(
  lastSuccessAt: Date | null,
  snapshotSource: CareerSnapshotSource | null,
  now = new Date(),
): CareerFreshness {
  if (!lastSuccessAt) {
    return 'unavailable'
  }

  if (snapshotSource === 'legacy-v2') {
    return 'stale'
  }

  return now.getTime() - lastSuccessAt.getTime() <= CAREER_FRESHNESS_MS ? 'fresh' : 'stale'
}
