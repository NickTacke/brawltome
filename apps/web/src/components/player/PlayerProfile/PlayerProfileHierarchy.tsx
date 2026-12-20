import type { PlayerRankedProfileContract } from '@brawltome/contracts'
import { oneVsOneFreshness } from '@/lib/section-freshness'
import { aggregateRichWeaponStats } from '@/lib/weapon-aggregation'
import { CombatCard } from '../CombatCard'
import { LegendSection } from '../LegendSection'
import type { CareerLegendView, PlayerProfileView, PlayerSummaryView } from '../player-view'
import { toCareerLegendView } from '../player-view'
import { RankedCard } from '../RankedCard'
import { RatingChart } from '../RatingChart'
import { TeamSection } from '../TeamSection'
import { WeaponSection } from '../WeaponSection'
import { ProfileHeader } from './ProfileHeader'

interface PlayerProfileHierarchyProps {
  player: PlayerProfileView
  refreshing: boolean
  careerRefreshing: boolean
}

function careerLegends(player: PlayerProfileView): CareerLegendView[] {
  if (!player.career?.snapshot) {
    return []
  }

  return player.career.snapshot.legends.map(toCareerLegendView)
}

function rankedTeams(profile: PlayerRankedProfileContract | null) {
  const snapshot = profile?.snapshot

  if (!snapshot) {
    return []
  }

  return [
    ...snapshot.fixedTeams,
    ...snapshot.soloQueue.map((team) => ({
      ...team,
      brawlhallaIdOne: profile.brawlhallaId,
      brawlhallaIdTwo: 0 as const,
    })),
  ].sort((left, right) => right.rating - left.rating)
}

function playerSummary(player: PlayerProfileView): PlayerSummaryView {
  const ranked = player.currentSeason?.snapshot
  const career = player.career?.snapshot
  // Until the first V0 refresh lands, the 1v1 leaderboard standing stands in for the ranked snapshot.
  const standing = ranked ? null : (player.leaderboardStanding ?? null)
  const oneVsOne = ranked?.oneVsOne ?? standing
  const oneVsOneUpdated = oneVsOneFreshness(player.currentSeason, player.leaderboardStanding)

  return {
    rating: oneVsOne?.rating ?? null,
    peakRating: oneVsOne?.peakRating ?? null,
    tier: oneVsOne?.tier ?? null,
    rankedGames: oneVsOne?.games,
    rankedWins: oneVsOne?.wins,
    rankedLastUpdated: oneVsOneUpdated?.at ?? null,
    rankedSource: standing ? 'leaderboard' : ranked ? 'v0' : null,
    rankedFreshnessSource: oneVsOneUpdated?.source ?? null,
    ratingHistory: ranked?.ratingHistory ?? [],
    xp: career?.account.xp ?? null,
    level: career?.account.level ?? null,
    xpPercentage: career?.account.xpPercentage ?? null,
    totalGames: career?.combat.games,
    totalWins: career?.combat.wins,
    statsLastUpdated: career ? (player.career?.lastSuccessAt ?? null) : null,
  }
}

export function PlayerProfileHierarchy({ player, refreshing }: PlayerProfileHierarchyProps) {
  const allLegends = careerLegends(player).sort((left, right) => (right.xp ?? 0) - (left.xp ?? 0))
  const rankedLegends = player.currentSeason?.snapshot?.rankedLegends ?? []
  const teams = rankedTeams(player.currentSeason)
  const display = playerSummary(player)
  const weaponStats = aggregateRichWeaponStats(allLegends, rankedLegends)

  const topLegend = player.career?.snapshot
    ? (allLegends[0] ??
      (player.currentSeason?.snapshot?.mainLegend
        ? { legendNameKey: player.currentSeason.snapshot.mainLegend.legendNameKey }
        : null))
    : player.bestLegendNameKey
      ? { legendNameKey: player.bestLegendNameKey }
      : (allLegends[0] ??
        (player.currentSeason?.snapshot?.mainLegend
          ? { legendNameKey: player.currentSeason.snapshot.mainLegend.legendNameKey }
          : null))

  return (
    <>
      <ProfileHeader
        player={player}
        topLegend={topLegend}
        aliases={player.aliases.toSorted((left, right) => left.localeCompare(right))}
        refreshing={refreshing}
      />

      <div id="ranked" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <RankedCard player={display} rankedTeams={teams} />
        <CombatCard player={display} />
      </div>

      <div id="rating-history">
        {display.ratingHistory.length > 1 ? (
          <RatingChart data={display.ratingHistory} />
        ) : (
          <p className="text-sm text-muted-foreground">Rating history will appear after two complete observations.</p>
        )}
      </div>

      <div id="weapons">
        {weaponStats.length > 0 ? (
          <WeaponSection weaponStats={weaponStats} />
        ) : (
          <p className="text-sm text-muted-foreground">No weapon statistics are available yet.</p>
        )}
      </div>

      <div id="legends">
        {allLegends.length > 0 ? (
          <LegendSection
            allLegends={allLegends}
            rankedLegends={rankedLegends}
            rankedAvailable={Boolean(player.currentSeason?.snapshot)}
            updatedAt={player.career?.lastSuccessAt ?? null}
          />
        ) : (
          <p className="text-sm text-muted-foreground">No legend statistics are available yet.</p>
        )}
      </div>

      <div id="teams">
        {teams.length > 0 ? (
          <TeamSection
            player={{ name: player.name, rankedLastUpdated: player.currentSeason?.lastSuccessAt ?? null }}
            rankedTeams={teams}
            brawlhallaId={player.brawlhallaId}
          />
        ) : (
          <p className="text-sm text-muted-foreground">No ranked 2v2 teams are available yet.</p>
        )}
      </div>
    </>
  )
}
