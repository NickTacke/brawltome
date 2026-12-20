import type { PlayerCareerProfileContract, PlayerRankedProfileContract } from '@brawltome/contracts'
import { getLegendById, normalizeWeaponName } from '@brawltome/game-data'
import type { LeaderboardStanding } from '@/lib/player-reference'
import type { FreshnessSource } from '@/lib/section-freshness'

type CareerSnapshot = NonNullable<PlayerCareerProfileContract['snapshot']>
type RankedSnapshot = NonNullable<PlayerRankedProfileContract['snapshot']>
type CareerLegend = CareerSnapshot['legends'][number]

export type RankedLegendStanding = RankedSnapshot['rankedLegends'][number]
export type RatingHistoryPoint = RankedSnapshot['ratingHistory'][number]

export interface PlayerProfileView {
  brawlhallaId: number
  name: string
  bestLegendNameKey?: string | null
  legacyRating?: number | null
  aliases: string[]
  clan: { clanId: number; clanName: string } | null
  currentSeason: PlayerRankedProfileContract | null
  career: PlayerCareerProfileContract | null
  leaderboardStanding?: LeaderboardStanding | null
}

// the per-weapon numbers sit flat on the legend, with the weapon slots named after the reference legend
export interface CareerLegendView extends Omit<CareerLegend, 'weaponOne' | 'weaponTwo'> {
  bioName: string
  weaponOne: string | null
  weaponTwo: string | null
  timeHeldWeaponOne: number
  timeHeldWeaponTwo: number
  koWeaponOne: number
  koWeaponTwo: number
  koUnarmed: number
  damageWeaponOne: string
  damageWeaponTwo: string
  damageUnarmed: string
}

export function toCareerLegendView(legend: CareerLegend): CareerLegendView {
  const reference = getLegendById(legend.legendId)

  return {
    ...legend,
    bioName: legend.legendNameKey,
    weaponOne: reference ? normalizeWeaponName(reference.weaponOne) : null,
    weaponTwo: reference ? normalizeWeaponName(reference.weaponTwo) : null,
    timeHeldWeaponOne: legend.weaponOne.heldTime,
    timeHeldWeaponTwo: legend.weaponTwo.heldTime,
    koWeaponOne: legend.weaponOne.kos,
    koWeaponTwo: legend.weaponTwo.kos,
    koUnarmed: legend.unarmed.kos,
    damageWeaponOne: legend.weaponOne.damage,
    damageWeaponTwo: legend.weaponTwo.damage,
    damageUnarmed: legend.unarmed.damage,
  }
}

export interface PlayerSummaryView {
  rating: number | null
  peakRating: number | null
  tier: string | null
  rankedGames: number | undefined
  rankedWins: number | undefined
  rankedLastUpdated: string | Date | null
  rankedSource: 'leaderboard' | 'v0' | null
  rankedFreshnessSource: FreshnessSource | null
  ratingHistory: RatingHistoryPoint[]
  xp: number | null
  level: number | null
  xpPercentage: number | null
  totalGames: number | undefined
  totalWins: number | undefined
  statsLastUpdated: string | null
}
