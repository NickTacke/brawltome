import type { Database, Sql } from '@brawltome/foundation'
import { createPostgresLeaderboardRanked } from '../../db/ladder/leaderboard-ranked'

export type Numbers = {
  region: string
  rating: number
  peakRating: number
  tier: string
  wins: number
  games: number
}

const defaultNumbers: Numbers = {
  region: 'EU',
  rating: 1800,
  peakRating: 1850,
  tier: 'Platinum 2',
  wins: 12,
  games: 20,
}

export function numbers(changes: Partial<Numbers> = {}): Numbers {
  return { ...defaultNumbers, ...changes }
}

// both are wednesdays, so season 40 starts on the first one at 14:00 UTC and season 41 on the second. the ladder is back
// at 16:00
export const seasonFortyDay = '2026-06-24'
export const seasonFortyOneDay = '2026-09-23'

// a season start is found where the game counts of many players fall on one day
export async function insertSeasonStarts(sql: Sql, firstId = 900_000) {
  await sql`
    INSERT INTO players.ranked_profiles (brawlhalla_id, checked_at)
    SELECT id, now() FROM generate_series(${firstId}::integer, ${firstId}::integer + 29) id
  `

  for (const day of [seasonFortyDay, seasonFortyOneDay]) {
    await sql`
      INSERT INTO players.ranked_rating_history (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at)
      SELECT id, 1500, 1500, 'Gold 1', 1, games, recorded_at::timestamptz
      FROM generate_series(${firstId}::integer, ${firstId}::integer + 29) id,
           (VALUES (40, ${`${day}T13:00:00Z`}), (2, ${`${day}T16:00:00Z`})) AS points (games, recorded_at)
    `
  }
}

// thirty players with 40 games before the reset and 2 after it, which is how a season start is found
export async function insertReset(sql: Sql, { before, after }: { before: string; after: string }) {
  await sql`
    INSERT INTO players.ranked_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
    SELECT id, 'Reset Player', ${after}, ${after}, 'EU', 1500, 1500, 'Gold 1', 1, 2
    FROM generate_series(1000, 1029) id
  `

  await sql`
    INSERT INTO players.ranked_rating_history (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at)
    SELECT id, 1500, 1500, 'Gold 1', 1, games, recorded_at::timestamptz
    FROM generate_series(1000, 1029) id, (VALUES (40, ${before}), (2, ${after})) AS points (games, recorded_at)
  `
}

// what the ladder scans and the deep crawl write
export function ladderWriter(database: Database) {
  const ladders = createPostgresLeaderboardRanked(database)

  return {
    oneVsOne: (seenAt: string, brawlhallaId: number, changes?: Partial<Numbers>) =>
      ladders.applyLeaderboardRanked({
        observedAt: new Date(seenAt),
        players: [{ brawlhallaId, ...numbers(changes) }],
      }),

    soloTwoVsTwo: (seenAt: string, brawlhallaId: number, changes?: Partial<Numbers>) =>
      ladders.applyLeaderboardSoloQueue({
        observedAt: new Date(seenAt),
        players: [{ brawlhallaId, ...numbers(changes) }],
      }),

    team: (seenAt: string, [one, two]: [number, number], changes?: Partial<Numbers>) =>
      ladders.applyLeaderboardTeams({
        observedAt: new Date(seenAt),
        teams: [{ brawlhallaIdOne: one, brawlhallaIdTwo: two, ...numbers(changes) }],
      }),
  }
}

type Refresh = {
  brawlhallaId: number
  seenAt: string
  name?: string | null
  mainLegend?: { id: number; nameKey: string }
  // zeros without them, as V0 answers for a mode nobody played
  oneVsOne?: Partial<Numbers>
  soloTwoVsTwo?: Partial<Numbers>
  teams?: Array<{ pair: [number, number] } & Partial<Numbers>>
}

function columns({ region, rating, peakRating, tier, wins, games }: Numbers) {
  return { region, rating, peak_rating: peakRating, tier, wins, games }
}

const unplayed: Numbers = { region: '', rating: 0, peakRating: 0, tier: 'Tin 0', wins: 0, games: 0 }

// a player's last profile refresh through V0
export async function insertRefresh(sql: Sql, refresh: Refresh) {
  const { brawlhallaId, seenAt, name = null, mainLegend, oneVsOne, soloTwoVsTwo, teams = [] } = refresh

  await sql`
    INSERT INTO players.ranked_profiles ${sql({
      brawlhalla_id: brawlhallaId,
      player_name: name,
      checked_at: seenAt,
      last_success_at: seenAt,
      ranked_main_legend_id: mainLegend?.id ?? null,
      ranked_main_legend_name_key: mainLegend?.nameKey ?? null,
      ...columns(oneVsOne ? numbers(oneVsOne) : unplayed),
    })}
  `

  if (soloTwoVsTwo) {
    await sql`
      INSERT INTO players.ranked_solo_queue ${sql({
        brawlhalla_id: brawlhallaId,
        ordinal: 0,
        team_name: 'Solo',
        ...columns(numbers(soloTwoVsTwo)),
      })}
    `
  }

  for (const [ordinal, { pair, ...changes }] of teams.entries()) {
    await sql`
      INSERT INTO players.ranked_fixed_teams ${sql({
        brawlhalla_id: brawlhallaId,
        ordinal,
        brawlhalla_id_one: pair[0],
        brawlhalla_id_two: pair[1],
        team_name: 'Team',
        ...columns(numbers(changes)),
      })}
    `
  }
}

export async function insertLeaderboardName(sql: Sql, brawlhallaId: number, name: string) {
  await sql`
    INSERT INTO players.leaderboard_name_observations (brawlhalla_id, player_name, observed_at)
    VALUES (${brawlhallaId}, ${name}, '2026-10-01T00:00:00Z')
  `
}

export async function insertAlias(sql: Sql, brawlhallaId: number, alias: string, seenAt = '2026-10-01T00:00:00Z') {
  await sql`
    INSERT INTO players.discovery_aliases (brawlhalla_id, normalized_alias, display_alias, observed_at)
    VALUES (${brawlhallaId}, ${alias.toLowerCase()}, ${alias}, ${seenAt})
  `
}

const archive = { observed_at: '2026-01-01T00:00:00Z', archive_checksum: '0'.repeat(64) }

// names from the V2 import, which came in two parts
export async function insertImportedNames(
  sql: Sql,
  brawlhallaId: number,
  names: { discovery?: string; profile?: string; alias?: string; mainLegendId?: number },
) {
  const { discovery, profile, alias, mainLegendId = null } = names

  if (discovery) {
    await sql`
      INSERT INTO players.legacy_discovery_profiles
      ${sql({ brawlhalla_id: brawlhallaId, player_name: discovery, view_count: 0, ...archive })}
    `
  }

  if (profile) {
    await sql`
      INSERT INTO players.legacy_profile_discovery
      ${sql({ brawlhalla_id: brawlhallaId, player_name: profile, best_legend: mainLegendId, ...archive })}
    `
  }

  if (alias) {
    await sql`
      INSERT INTO players.legacy_discovery_aliases
      ${sql({ brawlhalla_id: brawlhallaId, normalized_alias: alias.toLowerCase(), display_alias: alias, ...archive })}
    `
  }
}

// the xp of each legend they played, by legend id
export async function insertCareerLegends(sql: Sql, brawlhallaId: number, xpById: Record<number, number>) {
  await sql`INSERT INTO players.career_profiles (brawlhalla_id, checked_at) VALUES (${brawlhallaId}, now())`

  for (const [ordinal, [legendId, xp]] of Object.entries(xpById).entries()) {
    await sql`
      INSERT INTO players.career_legends (
        brawlhalla_id, ordinal, legend_id, legend_name_key, xp, level, xp_percentage, games, wins, match_time,
        kos, falls, suicides, team_kos, damage_dealt, damage_taken, damage_unarmed, ko_unarmed,
        damage_thrown_item, ko_thrown_item, damage_gadgets, ko_gadgets, damage_weapon_one, ko_weapon_one,
        time_held_weapon_one, damage_weapon_two, ko_weapon_two, time_held_weapon_two
      )
      VALUES (
        ${brawlhallaId}, ${ordinal}, ${Number(legendId)}, ${`legend ${legendId}`}, ${xp}, 1, 0, 1, 1, 1,
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
      )
    `
  }
}
