import type { Database, Queryable } from '@brawltome/foundation'
import { commitInteractiveSection } from '@brawltome/queue'
import type { V0RankedSnapshot } from '../../domain/ranked-profile'
import type { CanonicalRankedEffect, CanonicalWriteResult } from '../../domain/ranked-write'
import { readTeammateNames } from '../../domain/teammate-names'
import { isNewerUpdate } from '../../domain/update-order'
import { recordTeammateNameSignals } from '../names/teammate-name-signals'

const RANKED_PLAYER_LOCK_NAMESPACE = 196

async function lockRankedPlayer(sql: Queryable, brawlhallaId: number): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(${RANKED_PLAYER_LOCK_NAMESPACE}, ${brawlhallaId})`
}

export async function applyRankedSnapshot(
  database: Database,
  snapshot: V0RankedSnapshot,
  effect: CanonicalRankedEffect,
): Promise<CanonicalWriteResult> {
  return database.sql.begin(async (sql) => {
    if (!(await commitInteractiveSection(sql, effect))) {
      return 'lease-lost' as const
    }

    await lockRankedPlayer(sql, snapshot.brawlhallaId)

    const inserted = await sql<Array<{ operation_id: string }>>`
      INSERT INTO players.interactive_refresh_effects (operation_id, section, lease_token)
      VALUES (${effect.effectOperationId ?? effect.operationId}::uuid, ${effect.section}, ${effect.leaseToken})
      ON CONFLICT (operation_id, section) DO NOTHING
      RETURNING operation_id
    `

    if (!inserted[0]) {
      return 'already-applied' as const
    }

    const [current] = await sql<Array<{ v0_effect_created_at: string | null; v0_effect_operation_id: string | null }>>`
      SELECT to_char(v0_effect_created_at AT TIME ZONE 'UTC',
               'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS v0_effect_created_at,
             v0_effect_operation_id
      FROM players.ranked_profiles
      WHERE brawlhalla_id = ${snapshot.brawlhallaId}
      FOR UPDATE
    `

    if (
      current &&
      !isNewerUpdate(
        { createdAt: effect.effectCreatedAt, operationId: effect.effectOperationId ?? effect.operationId },
        { createdAt: current.v0_effect_created_at, operationId: current.v0_effect_operation_id },
      )
    ) {
      return 'stale' as const
    }

    const [clock] = await sql<Array<{ observed_at: Date }>>`SELECT clock_timestamp() AS observed_at`
    const observedAt = clock.observed_at

    const [previous] = await sql<Array<{ player_name: string | null }>>`
      SELECT player_name FROM players.ranked_profiles WHERE brawlhalla_id = ${snapshot.brawlhallaId}
    `

    const [reference] = snapshot.name
      ? []
      : await sql<Array<{ player_name: string | null }>>`
          SELECT player_name, 0 AS source_rank FROM players.career_profiles
          WHERE brawlhalla_id = ${snapshot.brawlhallaId} AND last_success_at IS NOT NULL
          UNION ALL
          SELECT player_name, 1 AS source_rank FROM players.legacy_discovery_profiles
          WHERE brawlhalla_id = ${snapshot.brawlhallaId}
          UNION ALL
          SELECT player_name, 2 AS source_rank FROM players.legacy_profile_discovery
          WHERE brawlhalla_id = ${snapshot.brawlhallaId}
          ORDER BY source_rank
          LIMIT 1
        `

    const playerName = snapshot.name ?? previous?.player_name ?? reference?.player_name ?? null
    const one = snapshot.oneVsOne

    await sql`
      INSERT INTO players.ranked_profiles
        (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating,
         tier, wins, games, global_rank, region_rank, ranked_main_legend_id,
         ranked_main_legend_name_key, v0_effect_created_at, v0_effect_operation_id)
      VALUES
        (${snapshot.brawlhallaId}, ${playerName}, ${observedAt}, ${observedAt}, ${one.region},
         ${one.rating}, ${one.peakRating}, ${one.tier}, ${one.wins}, ${one.games}, ${one.globalRank},
         ${one.regionRank}, ${snapshot.rankedMainLegend?.legendId ?? null},
         ${snapshot.rankedMainLegend?.legendNameKey ?? null}, ${effect.effectCreatedAt},
         ${effect.effectOperationId ?? effect.operationId}::uuid)
      ON CONFLICT (brawlhalla_id) DO UPDATE SET
        player_name = EXCLUDED.player_name,
        checked_at = EXCLUDED.checked_at,
        last_success_at = EXCLUDED.last_success_at,
        region = EXCLUDED.region,
        rating = EXCLUDED.rating,
        peak_rating = EXCLUDED.peak_rating,
        tier = EXCLUDED.tier,
        wins = EXCLUDED.wins,
        games = EXCLUDED.games,
        global_rank = EXCLUDED.global_rank,
        region_rank = EXCLUDED.region_rank,
        ranked_main_legend_id = EXCLUDED.ranked_main_legend_id,
        ranked_main_legend_name_key = EXCLUDED.ranked_main_legend_name_key,
        v0_effect_created_at = EXCLUDED.v0_effect_created_at,
        v0_effect_operation_id = EXCLUDED.v0_effect_operation_id
    `

    if (snapshot.name && previous?.player_name && previous.player_name !== snapshot.name) {
      await sql`
        INSERT INTO players.discovery_aliases (brawlhalla_id, normalized_alias, display_alias, observed_at)
        VALUES (${snapshot.brawlhallaId}, ${previous.player_name.toLowerCase()}, ${previous.player_name}, ${observedAt})
        ON CONFLICT (brawlhalla_id, normalized_alias) DO UPDATE
        SET display_alias = EXCLUDED.display_alias, observed_at = EXCLUDED.observed_at
      `
    }

    await Promise.all([
      sql`DELETE FROM players.ranked_legends WHERE brawlhalla_id = ${snapshot.brawlhallaId}`,
      sql`DELETE FROM players.ranked_fixed_teams WHERE brawlhalla_id = ${snapshot.brawlhallaId}`,
      sql`DELETE FROM players.ranked_solo_queue WHERE brawlhalla_id = ${snapshot.brawlhallaId}`,
    ])

    if (snapshot.rankedLegends.length > 0) {
      await sql`
        INSERT INTO players.ranked_legends ${sql(
          snapshot.rankedLegends.map((legend, ordinal) => ({
            brawlhalla_id: snapshot.brawlhallaId,
            ordinal,
            legend_id: legend.legendId,
            legend_name_key: legend.legendNameKey,
            rating: legend.rating,
            peak_rating: legend.peakRating,
            tier: legend.tier,
            wins: legend.wins,
            games: legend.games,
          })),
        )}
      `
    }

    if (snapshot.fixedTeams.length > 0) {
      await sql`
        INSERT INTO players.ranked_fixed_teams ${sql(
          snapshot.fixedTeams.map((team, ordinal) => ({
            brawlhalla_id: snapshot.brawlhallaId,
            ordinal,
            brawlhalla_id_one: team.brawlhallaIdOne,
            brawlhalla_id_two: team.brawlhallaIdTwo,
            team_name: team.teamName,
            rating: team.rating,
            peak_rating: team.peakRating,
            tier: team.tier,
            wins: team.wins,
            games: team.games,
            region: team.region,
            global_rank: team.globalRank,
          })),
        )}
      `
    }

    if (snapshot.soloQueue.length > 0) {
      await sql`
        INSERT INTO players.ranked_solo_queue ${sql(
          snapshot.soloQueue.map((solo, ordinal) => ({
            brawlhalla_id: snapshot.brawlhallaId,
            ordinal,
            second_player_id: 0,
            team_name: solo.teamName,
            rating: solo.rating,
            peak_rating: solo.peakRating,
            tier: solo.tier,
            wins: solo.wins,
            games: solo.games,
            region: solo.region,
            global_rank: solo.globalRank,
          })),
        )}
      `
    }

    await recordTeammateNameSignals(sql, {
      profileBrawlhallaId: snapshot.brawlhallaId,
      observedAt,
      names: readTeammateNames(snapshot),
    })

    if (one.rating > 0) {
      const [last] = await sql<Array<{ rating: number; games: number }>>`
        SELECT rating, games
        FROM players.ranked_rating_history
        WHERE brawlhalla_id = ${snapshot.brawlhallaId}
          AND history_source = 'v0-player-snapshot'
        ORDER BY recorded_at DESC, source_order DESC NULLS LAST, id DESC
        LIMIT 1
      `

      if (!last || last.rating !== one.rating || last.games !== one.games) {
        await sql`
          INSERT INTO players.ranked_rating_history
            (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at)
          VALUES
            (${snapshot.brawlhallaId}, ${one.rating}, ${one.peakRating}, ${one.tier}, ${one.wins},
             ${one.games}, ${observedAt})
        `
      }
    }

    return 'applied' as const
  })
}
