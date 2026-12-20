import type { Database, Sql } from '@brawltome/foundation'
import { legendSlug } from '@brawltome/game-data'
import { getLegendById } from '@brawltome/game-data/legends'
import { acquireActiveLease, commitInteractiveSection } from '@brawltome/queue'
import { selectCanonicalPlayerName } from '../reference'
import { readTeammateNames, recordTeammateNameSignals } from '../teammate-name-signals'
import type { MainLegend, RankedPlayerProfile, RankedPlayerQueries, RankedPulseSourceStatus } from './model'
import { deriveObservedRatingDirection, RANKED_FRESHNESS_SECONDS, rankedFreshness } from './model'
import type { V0RankedSnapshot, V1RankedPulse } from './source'

export type CanonicalRankedEffect = {
  operationId: string
  effectOperationId?: string
  leaseOwner: string
  leaseToken: number
  effectCreatedAt: string
  section: 'ranked'
}

export type RankedWriteResult = 'applied' | 'already-applied' | 'lease-lost' | 'no-op' | 'stale'
type FencedResult = 'applied' | 'already-applied' | 'lease-lost'
type CanonicalWriteResult = FencedResult | 'stale'
type CareerMainLegendResolver = (brawlhallaId: number) => Promise<Omit<MainLegend, 'source'> | null>

type ProfileRow = {
  brawlhalla_id: number
  checked_at: Date
  last_success_at: Date | null
  region: string | null
  rating: number | null
  peak_rating: number | null
  tier: string | null
  wins: number | null
  games: number | null
  global_rank: number | null
  region_rank: number | null
  ranked_main_legend_id: number | null
  ranked_main_legend_name_key: string | null
  v0_effect_created_at: string | null
  v0_effect_operation_id: string | null
  pulse_rating: number | null
  pulse_peak_rating: number | null
  pulse_wins: number | null
  pulse_games: number | null
  pulse_effect_created_at: string | null
  pulse_effect_operation_id: string | null
  pulse_checked_at: Date | null
  observation_region: string | null
  observation_rating: number | null
  observation_peak_rating: number | null
  observation_tier: string | null
  observation_wins: number | null
  observation_games: number | null
  observation_observed_at: Date | null
  pulse_last_success_at: Date | null
}

type ValuesRow = {
  rating: number
  peak_rating: number
  tier: string
  wins: number
  games: number
}

type HistoryRow = Omit<ValuesRow, 'tier'> & {
  tier: string | null
  recorded_at: Date
  history_source: 'v0-player-snapshot' | 'v2-legacy'
}

type PulseValuesRow = {
  pulse_rating: number | null
  pulse_peak_rating: number | null
  pulse_wins: number | null
  pulse_games: number | null
  pulse_effect_created_at: string | null
  pulse_effect_operation_id: string | null
}

type UpdateOrder = { createdAt: string | null; operationId: string | null }
const RANKED_PLAYER_LOCK_NAMESPACE = 196

async function lockRankedPlayer(sql: Sql, brawlhallaId: number): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(${RANKED_PLAYER_LOCK_NAMESPACE}, ${brawlhallaId})`
}

function values(row: ValuesRow) {
  return {
    rating: row.rating,
    peakRating: row.peak_rating,
    tier: row.tier,
    wins: row.wins,
    games: row.games,
  }
}

function isNewer(left: UpdateOrder, right: UpdateOrder): boolean {
  if (!left.createdAt) {
    return false
  }

  if (!right.createdAt) {
    return true
  }

  if (left.createdAt !== right.createdAt) {
    return left.createdAt > right.createdAt
  }

  return (left.operationId ?? '') > (right.operationId ?? '')
}

function pulseIsEffective(row: PulseValuesRow, canonicalOrder: UpdateOrder): boolean {
  return isNewer({ createdAt: row.pulse_effect_created_at, operationId: row.pulse_effect_operation_id }, canonicalOrder)
}

function effectiveValues(row: ValuesRow & PulseValuesRow, canonicalOrder: UpdateOrder) {
  if (!pulseIsEffective(row, canonicalOrder)) {
    return values(row)
  }

  return {
    rating: row.pulse_rating ?? row.rating,
    peakRating: row.pulse_peak_rating ?? row.peak_rating,
    tier: row.tier,
    wins: row.pulse_wins ?? row.wins,
    games: row.pulse_games ?? row.games,
  }
}

// When the values effectiveValues picked were fetched: the V0 refresh, or the pulse that overrides it. A leaderboard
// observation only wins when it is newer than that, so the newest source is always the one shown.
function effectiveValuesAt(
  row: PulseValuesRow,
  canonicalOrder: UpdateOrder,
  v0RefreshedAt: number,
  pulseAt: Date | null,
): number {
  if (!pulseIsEffective(row, canonicalOrder)) {
    return v0RefreshedAt
  }

  return Math.max(v0RefreshedAt, pulseAt?.getTime() ?? 0)
}

type ObservationValuesRow = {
  observation_rating: number | null
  observation_peak_rating: number | null
  observation_tier: string | null
  observation_wins: number | null
  observation_games: number | null
  observation_observed_at: Date | null
}

// Solo queue and fixed team numbers from a leaderboard observation newer than the values currently shown; names,
// regions and ranks stay with the V0 snapshot.
function withNewerObservation(
  current: ReturnType<typeof values>,
  row: ObservationValuesRow,
  refreshedAt: number,
): ReturnType<typeof values> {
  if (
    !row.observation_observed_at ||
    row.observation_observed_at.getTime() <= refreshedAt ||
    row.observation_rating === null ||
    row.observation_peak_rating === null ||
    row.observation_wins === null ||
    row.observation_games === null
  ) {
    return current
  }

  return {
    rating: row.observation_rating,
    peakRating: row.observation_peak_rating,
    tier: row.observation_tier ?? current.tier,
    wins: row.observation_wins,
    games: row.observation_games,
  }
}

// The leaderboard re-observes ranked 1v1 standings every scan, so a player's numbers can be newer there than in the
// last V0 refresh. Only those numbers move; ranks, legends, and teams stay with the V0 snapshot they came from.
function withLeaderboardObservation(
  profile: ProfileRow,
  current: ReturnType<typeof values> & { region: string },
  refreshedAt: number,
): ReturnType<typeof values> & { region: string } {
  const observedAt = profile.observation_observed_at

  if (
    !observedAt ||
    profile.observation_rating === null ||
    profile.observation_peak_rating === null ||
    profile.observation_wins === null ||
    profile.observation_games === null ||
    !profile.observation_region
  ) {
    return current
  }

  if (observedAt.getTime() <= refreshedAt) {
    return current
  }

  return {
    rating: profile.observation_rating,
    peakRating: profile.observation_peak_rating,
    tier: profile.observation_tier ?? current.tier,
    wins: profile.observation_wins,
    games: profile.observation_games,
    region: profile.observation_region,
  }
}

type CrawlOnlyNames = {
  ranked_name: string | null
  ranked_at: string | null
  legacy_name: string | null
  career_name: string | null
  career_at: string | null
  career_legacy: boolean | null
  leaderboard_name: string | null
  leaderboard_at: string | null
}

type CrawlOnlyRow = {
  brawlhalla_id_one: number
  brawlhalla_id_two: number
  region: string
  rating: number
  peak_rating: number
  tier: string
  wins: number
  games: number
  one_names: CrawlOnlyNames | null
  two_names: CrawlOnlyNames | null
}

// The name the player reference would show: the same evidence, picked the same way.
function crawlOnlyName(brawlhallaId: number, names: CrawlOnlyNames | null): string | null {
  if (!names) {
    return null
  }

  const evidence = (name: string | null, at: string | null, legacy = false) =>
    name ? { name, observedAt: at ? new Date(at) : null, legacy } : null

  return (
    selectCanonicalPlayerName({
      brawlhallaId,
      ranked: evidence(names.ranked_name, names.ranked_at) ?? evidence(names.legacy_name, null),
      career: evidence(names.career_name, names.career_at, names.career_legacy === true),
      leaderboard: evidence(names.leaderboard_name, names.leaderboard_at),
    })?.name ?? null
  )
}

export function createPostgresRankedPlayers(
  database: Database,
  options: {
    resolveCareerMainLegend?: CareerMainLegendResolver
    now?: () => Date
  } = {},
): RankedPlayerQueries & {
  referenceById(brawlhallaId: number): Promise<{
    brawlhallaId: number
    name: string
    observedAt: Date | null
    bestLegendNameKey: string | null
    legacyRating: number | null
  } | null>
  recordChecked(brawlhallaId: number, effect: CanonicalRankedEffect): Promise<FencedResult>
  recordPulseChecked(brawlhallaId: number, effect: CanonicalRankedEffect): Promise<RankedWriteResult>
  pulseStatusById(brawlhallaId: number): Promise<RankedPulseSourceStatus | null>
  applySnapshot(snapshot: V0RankedSnapshot, effect: CanonicalRankedEffect): Promise<CanonicalWriteResult>
  applyPulse(pulse: V1RankedPulse, effect: CanonicalRankedEffect): Promise<RankedWriteResult>
} {
  const client = database.sql
  const now = options.now ?? (() => new Date())

  return {
    async referenceById(brawlhallaId) {
      const [profile] = await client<
        Array<{
          brawlhalla_id: number
          player_name: string
          observed_at: Date | null
          legend_name_key: string | null
          best_legend: number | null
          legacy_rating: number | null
        }>
      >`
        SELECT identity.brawlhalla_id, identity.player_name, identity.observed_at, identity.legend_name_key,
               profile.best_legend, profile.rating AS legacy_rating
        FROM (
          SELECT ranked.brawlhalla_id, ranked.player_name, ranked.last_success_at AS observed_at,
                 ranked.ranked_main_legend_name_key AS legend_name_key, 0 AS source_rank
          FROM players.ranked_profiles ranked
          WHERE ranked.brawlhalla_id = ${brawlhallaId}
            AND ranked.last_success_at IS NOT NULL AND ranked.player_name IS NOT NULL
          UNION ALL
          SELECT legacy.brawlhalla_id, legacy.player_name, NULL::timestamptz, NULL::text, 1 AS source_rank
          FROM players.legacy_discovery_profiles legacy
          WHERE legacy.brawlhalla_id = ${brawlhallaId}
          UNION ALL
          SELECT profile.brawlhalla_id, profile.player_name, NULL::timestamptz, NULL::text, 2 AS source_rank
          FROM players.legacy_profile_discovery profile
          WHERE profile.brawlhalla_id = ${brawlhallaId}
        ) identity
        LEFT JOIN players.legacy_profile_discovery profile USING (brawlhalla_id)
        ORDER BY source_rank
        LIMIT 1
      `

      if (!profile) {
        return null
      }

      return {
        brawlhallaId: profile.brawlhalla_id,
        name: profile.player_name,
        observedAt: profile.observed_at,
        bestLegendNameKey:
          profile.legend_name_key ??
          (() => {
            const legend = getLegendById(profile.best_legend ?? 0)

            return legend ? legendSlug(legend.heroId, legend.displayName) : null
          })(),
        legacyRating: profile.legacy_rating,
      }
    },

    async byId(brawlhallaId) {
      const profile = await client.begin('isolation level repeatable read read only', async (transaction) => {
        const sql = transaction as unknown as Sql

        const [profile] = await sql<ProfileRow[]>`
        SELECT profile.brawlhalla_id, profile.checked_at, profile.last_success_at, profile.region,
               profile.rating, profile.peak_rating, profile.tier, profile.wins, profile.games,
               profile.global_rank, profile.region_rank, profile.ranked_main_legend_id,
               profile.ranked_main_legend_name_key,
               to_char(profile.v0_effect_created_at AT TIME ZONE 'UTC',
                 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS v0_effect_created_at,
               profile.v0_effect_operation_id, pulse.rating AS pulse_rating,
               pulse.peak_rating AS pulse_peak_rating, pulse.wins AS pulse_wins,
               pulse.games AS pulse_games, pulse.checked_at AS pulse_checked_at,
               pulse.last_success_at AS pulse_last_success_at,
               to_char(pulse.one_vs_one_effect_created_at AT TIME ZONE 'UTC',
                 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS pulse_effect_created_at,
               pulse.one_vs_one_effect_operation_id AS pulse_effect_operation_id,
               observation.region AS observation_region, observation.rating AS observation_rating,
               observation.peak_rating AS observation_peak_rating, observation.tier AS observation_tier,
               observation.wins AS observation_wins, observation.games AS observation_games,
               observation.observed_at AS observation_observed_at
        FROM players.ranked_profiles profile
        LEFT JOIN players.ranked_v1_pulse_state pulse USING (brawlhalla_id)
        LEFT JOIN players.leaderboard_ranked_observations observation USING (brawlhalla_id)
        WHERE profile.brawlhalla_id = ${brawlhallaId}
      `

        if (!profile) {
          return null
        }

        const freshness = rankedFreshness(profile.last_success_at, now())

        const sparsePulse = profile.pulse_checked_at
          ? { checkedAt: profile.pulse_checked_at, lastSuccessAt: profile.pulse_last_success_at }
          : null

        if (!profile.last_success_at) {
          return {
            brawlhallaId,
            checkedAt: profile.checked_at,
            lastSuccessAt: null,
            freshness,
            freshForSeconds: RANKED_FRESHNESS_SECONDS,
            sparsePulse,
            snapshot: null,
          }
        }

        const [legendRows, fixedTeamRows, soloRows, historyRows, crawlOnlyRows] = await Promise.all([
          sql<
            Array<
              ValuesRow & {
                legend_id: number
                legend_name_key: string
              }
            >
          >`
          SELECT legend_id, legend_name_key, rating, peak_rating, tier, wins, games
          FROM players.ranked_legends
          WHERE brawlhalla_id = ${brawlhallaId}
          ORDER BY ordinal
        `,
          sql<
            Array<
              ValuesRow &
                PulseValuesRow &
                ObservationValuesRow & {
                  pulse_observed_at: Date | null
                  brawlhalla_id_one: number
                  brawlhalla_id_two: number
                  team_name: string
                  region: string
                  global_rank: number | null
                }
            >
          >`
          SELECT team.brawlhalla_id_one, team.brawlhalla_id_two, team.team_name, team.rating,
                 team.peak_rating, team.tier, team.wins, team.games, team.region, team.global_rank,
                 pulse.rating AS pulse_rating, pulse.peak_rating AS pulse_peak_rating,
                 pulse.wins AS pulse_wins, pulse.games AS pulse_games,
                 to_char(pulse.effect_created_at AT TIME ZONE 'UTC',
                   'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS pulse_effect_created_at,
                 pulse.effect_operation_id AS pulse_effect_operation_id, pulse.observed_at AS pulse_observed_at,
                 observation.rating AS observation_rating, observation.peak_rating AS observation_peak_rating,
                 observation.tier AS observation_tier, observation.wins AS observation_wins,
                 observation.games AS observation_games, observation.observed_at AS observation_observed_at
          FROM players.ranked_fixed_teams team
          LEFT JOIN players.ranked_v1_fixed_team_pulses pulse
            ON pulse.brawlhalla_id = team.brawlhalla_id
            AND pulse.brawlhalla_id_one = LEAST(team.brawlhalla_id_one, team.brawlhalla_id_two)
            AND pulse.brawlhalla_id_two = GREATEST(team.brawlhalla_id_one, team.brawlhalla_id_two)
          LEFT JOIN players.leaderboard_team_observations observation
            ON observation.brawlhalla_id_one = LEAST(team.brawlhalla_id_one, team.brawlhalla_id_two)
            AND observation.brawlhalla_id_two = GREATEST(team.brawlhalla_id_one, team.brawlhalla_id_two)
          WHERE team.brawlhalla_id = ${brawlhallaId}
          ORDER BY team.ordinal
        `,
          sql<
            Array<
              ValuesRow &
                ObservationValuesRow & {
                  second_player_id: 0
                  team_name: string
                  region: string
                  global_rank: number | null
                }
            >
          >`
          SELECT solo.second_player_id, solo.team_name, solo.rating, solo.peak_rating, solo.tier, solo.wins,
                 solo.games, solo.region, solo.global_rank,
                 observation.rating AS observation_rating, observation.peak_rating AS observation_peak_rating,
                 observation.tier AS observation_tier, observation.wins AS observation_wins,
                 observation.games AS observation_games, observation.observed_at AS observation_observed_at
          FROM players.ranked_solo_queue solo
          LEFT JOIN players.leaderboard_solo_queue_observations observation USING (brawlhalla_id)
          WHERE solo.brawlhalla_id = ${brawlhallaId}
          ORDER BY ordinal
        `,
          sql<HistoryRow[]>`
          SELECT rating, peak_rating, tier, wins, games, recorded_at, history_source
          FROM players.ranked_rating_history
          WHERE brawlhalla_id = ${brawlhallaId}
          ORDER BY recorded_at DESC, source_order DESC NULLS LAST, id DESC
          LIMIT 365
        `,
          // Solo queue and fixed team standings the deep crawl saw after the V0 refresh that has no entry for them,
          // with the name evidence for both players. An older observation without a V0 entry is a left team.
          sql<CrawlOnlyRow[]>`
          WITH entries AS (
            SELECT observation.brawlhalla_id_one, observation.brawlhalla_id_two, observation.region,
                   observation.rating, observation.peak_rating, observation.tier, observation.wins, observation.games
            FROM players.leaderboard_team_observations observation
            WHERE (observation.brawlhalla_id_one = ${brawlhallaId} OR observation.brawlhalla_id_two = ${brawlhallaId})
              AND observation.observed_at > ${profile.last_success_at} AND observation.tier IS NOT NULL
              AND NOT EXISTS (
                SELECT 1 FROM players.ranked_fixed_teams team
                WHERE team.brawlhalla_id = ${brawlhallaId}
                  AND LEAST(team.brawlhalla_id_one, team.brawlhalla_id_two) = observation.brawlhalla_id_one
                  AND GREATEST(team.brawlhalla_id_one, team.brawlhalla_id_two) = observation.brawlhalla_id_two
              )
            UNION ALL
            SELECT observation.brawlhalla_id, 0, observation.region, observation.rating, observation.peak_rating,
                   observation.tier, observation.wins, observation.games
            FROM players.leaderboard_solo_queue_observations observation
            WHERE observation.brawlhalla_id = ${brawlhallaId}
              AND observation.observed_at > ${profile.last_success_at} AND observation.tier IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM players.ranked_solo_queue WHERE brawlhalla_id = ${brawlhallaId})
          ),
          names AS (
            SELECT ids.brawlhalla_id, ranked.player_name AS ranked_name, ranked.last_success_at AS ranked_at,
                   COALESCE(legacy.player_name, legacy_profile.player_name) AS legacy_name,
                   career.player_name AS career_name, career.last_success_at AS career_at,
                   career.snapshot_source = 'legacy-v2' AS career_legacy,
                   leaderboard.player_name AS leaderboard_name, leaderboard.observed_at AS leaderboard_at
            FROM (
              SELECT brawlhalla_id_one AS brawlhalla_id FROM entries
              UNION
              SELECT brawlhalla_id_two FROM entries WHERE brawlhalla_id_two > 0
            ) ids
            LEFT JOIN players.ranked_profiles ranked
              ON ranked.brawlhalla_id = ids.brawlhalla_id
              AND ranked.last_success_at IS NOT NULL AND ranked.player_name IS NOT NULL
            LEFT JOIN players.legacy_discovery_profiles legacy ON legacy.brawlhalla_id = ids.brawlhalla_id
            LEFT JOIN players.legacy_profile_discovery legacy_profile
              ON legacy_profile.brawlhalla_id = ids.brawlhalla_id
            LEFT JOIN players.career_profiles career
              ON career.brawlhalla_id = ids.brawlhalla_id
              AND career.last_success_at IS NOT NULL AND career.player_name IS NOT NULL
            LEFT JOIN players.leaderboard_name_observations leaderboard
              ON leaderboard.brawlhalla_id = ids.brawlhalla_id
          )
          SELECT entries.*, to_jsonb(one) AS one_names, to_jsonb(two) AS two_names
          FROM entries
          LEFT JOIN names one ON one.brawlhalla_id = entries.brawlhalla_id_one
          LEFT JOIN names two ON two.brawlhalla_id = entries.brawlhalla_id_two
          ORDER BY entries.rating DESC, entries.brawlhalla_id_one, entries.brawlhalla_id_two
        `,
        ])

        const canonicalOrder = {
          createdAt: profile.v0_effect_created_at,
          operationId: profile.v0_effect_operation_id,
        }

        // Each leaderboard observation competes with the source its values currently come from: the V0 refresh, or a
        // pulse that overrides it. Solo queue has no pulse. The pulse state's last_success_at also moves on team-only
        // pulses, so for 1v1 it is an upper bound on when the effective 1v1 pulse landed.
        const v0RefreshedAt = profile.last_success_at?.getTime() ?? 0

        const oneVsOne = withLeaderboardObservation(
          profile,
          {
            ...effectiveValues(profile as ProfileRow & ValuesRow, canonicalOrder),
            region: profile.region as string,
          },
          effectiveValuesAt(profile, canonicalOrder, v0RefreshedAt, profile.pulse_last_success_at),
        )

        const rankedMainLegend =
          profile.ranked_main_legend_id && profile.ranked_main_legend_name_key
            ? {
                legendId: profile.ranked_main_legend_id,
                legendNameKey: profile.ranked_main_legend_name_key,
                source: 'current-season' as const,
              }
            : null

        // Crawl-only entries carry no rank and are named like V0 names a team ("One+Two", lower id first, as the pair
        // is stored); a team whose partner has no known name is left out rather than shown nameless.
        const crawlOnlyFixedTeams: V0RankedSnapshot['fixedTeams'] = []
        const crawlOnlySoloQueue: V0RankedSnapshot['soloQueue'] = []

        for (const row of crawlOnlyRows) {
          const nameOne = crawlOnlyName(row.brawlhalla_id_one, row.one_names)

          const entryValues = {
            region: row.region,
            globalRank: null,
            rating: row.rating,
            peakRating: row.peak_rating,
            tier: row.tier,
            wins: row.wins,
            games: row.games,
          }

          if (row.brawlhalla_id_two === 0) {
            if (nameOne) {
              crawlOnlySoloQueue.push({ secondPlayerId: 0, teamName: nameOne, ...entryValues })
            }

            continue
          }

          const nameTwo = crawlOnlyName(row.brawlhalla_id_two, row.two_names)

          if (!nameOne || !nameTwo) {
            continue
          }

          crawlOnlyFixedTeams.push({
            brawlhallaIdOne: row.brawlhalla_id_one,
            brawlhallaIdTwo: row.brawlhalla_id_two,
            teamName: `${nameOne}+${nameTwo}`,
            ...entryValues,
          })
        }

        const ratingHistory = historyRows.map((row) => ({
          rating: row.rating,
          peakRating: row.peak_rating,
          tier: row.tier,
          wins: row.wins,
          games: row.games,
          source: row.history_source === 'v2-legacy' ? ('legacy-v2' as const) : ('v0-player-snapshot' as const),
          recordedAt: row.recorded_at,
        }))

        return {
          brawlhallaId,
          checkedAt: profile.checked_at,
          lastSuccessAt: profile.last_success_at,
          freshness,
          freshForSeconds: RANKED_FRESHNESS_SECONDS,
          sparsePulse,
          snapshot: {
            oneVsOne: {
              ...oneVsOne,
              globalRank: profile.global_rank,
              regionRank: profile.region_rank,
            },
            rankedLegends: legendRows.map((row) => ({
              legendId: row.legend_id,
              legendNameKey: row.legend_name_key,
              ...values(row),
            })),
            mainLegend: rankedMainLegend,
            fixedTeams: [
              ...fixedTeamRows.map((row) => ({
                brawlhallaIdOne: row.brawlhalla_id_one,
                brawlhallaIdTwo: row.brawlhalla_id_two,
                teamName: row.team_name,
                region: row.region,
                globalRank: row.global_rank,
                ...withNewerObservation(
                  effectiveValues(row, canonicalOrder),
                  row,
                  effectiveValuesAt(row, canonicalOrder, v0RefreshedAt, row.pulse_observed_at),
                ),
              })),
              ...crawlOnlyFixedTeams,
            ],
            soloQueue: [
              ...soloRows.map((row) => ({
                secondPlayerId: row.second_player_id,
                teamName: row.team_name,
                region: row.region,
                globalRank: row.global_rank,
                ...withNewerObservation(values(row), row, v0RefreshedAt),
              })),
              ...crawlOnlySoloQueue,
            ],
            ratingHistory,
            observedRatingDirection: deriveObservedRatingDirection(ratingHistory),
          },
        } satisfies RankedPlayerProfile
      })

      if (!profile?.snapshot || profile.snapshot.mainLegend) {
        return profile
      }

      // asked after the snapshot transaction ends: the career module shares this pool, and holding one connection
      // while waiting for another lets a burst of profile reads exhaust it
      const careerMainLegend = await options.resolveCareerMainLegend?.(brawlhallaId)

      if (!careerMainLegend) {
        return profile
      }

      const mainLegend = { ...careerMainLegend, source: 'career' as const }

      return { ...profile, snapshot: { ...profile.snapshot, mainLegend } }
    },

    async recordChecked(brawlhallaId, effect) {
      return client.begin(async (transaction) => {
        const sql = transaction as unknown as Sql

        if (!(await acquireActiveLease(sql, effect))) {
          return 'lease-lost' as const
        }

        await sql`
          INSERT INTO players.ranked_profiles (brawlhalla_id, checked_at)
          VALUES (${brawlhallaId}, clock_timestamp())
          ON CONFLICT (brawlhalla_id) DO UPDATE SET checked_at = EXCLUDED.checked_at
        `

        return 'applied' as const
      })
    },

    async recordPulseChecked(brawlhallaId, effect) {
      return client.begin(async (transaction) => {
        const sql = transaction as unknown as Sql

        if (!(await commitInteractiveSection(sql, effect))) {
          return 'lease-lost' as const
        }

        await lockRankedPlayer(sql, brawlhallaId)

        const inserted = await sql<Array<{ operation_id: string }>>`
          INSERT INTO players.interactive_refresh_effects (operation_id, section, lease_token)
          VALUES (${effect.effectOperationId ?? effect.operationId}::uuid, ${effect.section}, ${effect.leaseToken})
          ON CONFLICT (operation_id, section) DO NOTHING
          RETURNING operation_id
        `

        if (!inserted[0]) {
          return 'already-applied' as const
        }

        const recorded = await sql<Array<{ brawlhalla_id: number }>>`
          INSERT INTO players.ranked_v1_pulse_state (brawlhalla_id, checked_at)
          SELECT brawlhalla_id, clock_timestamp()
          FROM players.ranked_profiles
          WHERE brawlhalla_id = ${brawlhallaId} AND last_success_at IS NOT NULL
          ON CONFLICT (brawlhalla_id) DO UPDATE SET checked_at = EXCLUDED.checked_at
          RETURNING brawlhalla_id
        `

        return recorded[0] ? ('applied' as const) : ('no-op' as const)
      })
    },

    async pulseStatusById(brawlhallaId) {
      const [status] = await client<Array<{ checked_at: Date; last_success_at: Date | null }>>`
        SELECT checked_at, last_success_at
        FROM players.ranked_v1_pulse_state
        WHERE brawlhalla_id = ${brawlhallaId}
      `

      return status ? { checkedAt: status.checked_at, lastSuccessAt: status.last_success_at } : null
    },

    async applySnapshot(snapshot, effect) {
      return client.begin(async (transaction) => {
        const sql = transaction as unknown as Sql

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

        const [current] = await sql<
          Array<{ v0_effect_created_at: string | null; v0_effect_operation_id: string | null }>
        >`
          SELECT to_char(v0_effect_created_at AT TIME ZONE 'UTC',
                   'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS v0_effect_created_at,
                 v0_effect_operation_id
          FROM players.ranked_profiles
          WHERE brawlhalla_id = ${snapshot.brawlhallaId}
          FOR UPDATE
        `

        if (
          current &&
          !isNewer(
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

        await sql`
          UPDATE players.ranked_v1_pulse_state
          SET rating = NULL, peak_rating = NULL, wins = NULL, games = NULL,
              one_vs_one_effect_created_at = NULL, one_vs_one_effect_operation_id = NULL
          WHERE brawlhalla_id = ${snapshot.brawlhallaId}
            AND (one_vs_one_effect_created_at, one_vs_one_effect_operation_id::text) <=
              (${effect.effectCreatedAt}::timestamptz, ${effect.effectOperationId ?? effect.operationId}::text)
        `

        await sql`
          DELETE FROM players.ranked_v1_fixed_team_pulses
          WHERE brawlhalla_id = ${snapshot.brawlhallaId}
            AND (effect_created_at, effect_operation_id::text) <=
              (${effect.effectCreatedAt}::timestamptz, ${effect.effectOperationId ?? effect.operationId}::text)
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
    },

    async applyPulse(pulse, effect) {
      return client.begin(async (transaction) => {
        const sql = transaction as unknown as Sql

        if (!(await commitInteractiveSection(sql, effect))) {
          return 'lease-lost' as const
        }

        await lockRankedPlayer(sql, pulse.brawlhallaId)

        const [profile] = await sql<
          Array<{
            brawlhalla_id: number
            v0_effect_created_at: string | null
            v0_effect_operation_id: string | null
            pulse_effect_created_at: string | null
            pulse_effect_operation_id: string | null
          }>
        >`
          SELECT profile.brawlhalla_id,
                 to_char(profile.v0_effect_created_at AT TIME ZONE 'UTC',
                   'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS v0_effect_created_at,
                 profile.v0_effect_operation_id,
                 to_char(pulse.one_vs_one_effect_created_at AT TIME ZONE 'UTC',
                   'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS pulse_effect_created_at,
                 pulse.one_vs_one_effect_operation_id AS pulse_effect_operation_id
          FROM players.ranked_profiles profile
          LEFT JOIN players.ranked_v1_pulse_state pulse USING (brawlhalla_id)
          WHERE profile.brawlhalla_id = ${pulse.brawlhallaId} AND profile.last_success_at IS NOT NULL
          FOR UPDATE OF profile
        `

        if (!profile) {
          return 'no-op' as const
        }

        const incomingOrder = {
          createdAt: effect.effectCreatedAt,
          operationId: effect.effectOperationId ?? effect.operationId,
        }

        const [existingEffect] = await sql<Array<{ operation_id: string }>>`
          SELECT operation_id
          FROM players.interactive_refresh_effects
          WHERE operation_id = ${incomingOrder.operationId}::uuid AND section = ${effect.section}
        `

        if (existingEffect) {
          return 'already-applied' as const
        }

        const inserted = await sql<Array<{ operation_id: string }>>`
          INSERT INTO players.interactive_refresh_effects (operation_id, section, lease_token)
          VALUES (${incomingOrder.operationId}::uuid, ${effect.section}, ${effect.leaseToken})
          ON CONFLICT (operation_id, section) DO NOTHING
          RETURNING operation_id
        `

        if (!inserted[0]) {
          return 'already-applied' as const
        }

        const canonicalOrder = {
          createdAt: profile.v0_effect_created_at,
          operationId: profile.v0_effect_operation_id,
        }

        const previousPulseOrder = {
          createdAt: profile.pulse_effect_created_at,
          operationId: profile.pulse_effect_operation_id,
        }

        const newerThanCanonical = isNewer(incomingOrder, canonicalOrder)

        const oneVsOneApplied =
          pulse.oneVsOne !== null && newerThanCanonical && isNewer(incomingOrder, previousPulseOrder)

        const [clock] = await sql<Array<{ observed_at: Date }>>`SELECT clock_timestamp() AS observed_at`
        const observedAt = clock.observed_at

        if (oneVsOneApplied && pulse.oneVsOne) {
          const one = pulse.oneVsOne

          await sql`
            INSERT INTO players.ranked_v1_pulse_state
              (brawlhalla_id, checked_at, last_success_at, rating, peak_rating, wins, games,
               one_vs_one_effect_created_at, one_vs_one_effect_operation_id)
            VALUES
              (${pulse.brawlhallaId}, ${observedAt}, ${observedAt}, ${one.rating ?? null},
               ${one.peakRating ?? null}, ${one.wins ?? null}, ${one.games ?? null},
               ${incomingOrder.createdAt}, ${incomingOrder.operationId}::uuid)
            ON CONFLICT (brawlhalla_id) DO UPDATE SET
              checked_at = EXCLUDED.checked_at,
              last_success_at = EXCLUDED.last_success_at,
              rating = COALESCE(EXCLUDED.rating, players.ranked_v1_pulse_state.rating),
              peak_rating = COALESCE(EXCLUDED.peak_rating, players.ranked_v1_pulse_state.peak_rating),
              wins = COALESCE(EXCLUDED.wins, players.ranked_v1_pulse_state.wins),
              games = COALESCE(EXCLUDED.games, players.ranked_v1_pulse_state.games),
              one_vs_one_effect_created_at = EXCLUDED.one_vs_one_effect_created_at,
              one_vs_one_effect_operation_id = EXCLUDED.one_vs_one_effect_operation_id
          `
        }

        const teamResults = newerThanCanonical
          ? await Promise.all(
              pulse.fixedTeams.map(
                (team) => sql<Array<{ brawlhalla_id: number }>>`
                INSERT INTO players.ranked_v1_fixed_team_pulses
                  (brawlhalla_id, brawlhalla_id_one, brawlhalla_id_two, rating, peak_rating, wins, games,
                   effect_created_at, effect_operation_id, observed_at)
                SELECT ${pulse.brawlhallaId}, ${team.brawlhallaIdOne}, ${team.brawlhallaIdTwo},
                       ${team.values.rating ?? null}, ${team.values.peakRating ?? null}, ${team.values.wins ?? null},
                       ${team.values.games ?? null}, ${incomingOrder.createdAt}, ${incomingOrder.operationId}::uuid,
                       ${observedAt}
                FROM players.ranked_fixed_teams canonical
                WHERE canonical.brawlhalla_id = ${pulse.brawlhallaId}
                  AND LEAST(canonical.brawlhalla_id_one, canonical.brawlhalla_id_two) = ${team.brawlhallaIdOne}
                  AND GREATEST(canonical.brawlhalla_id_one, canonical.brawlhalla_id_two) = ${team.brawlhallaIdTwo}
                ON CONFLICT (brawlhalla_id, brawlhalla_id_one, brawlhalla_id_two) DO UPDATE SET
                  rating = COALESCE(EXCLUDED.rating, players.ranked_v1_fixed_team_pulses.rating),
                  peak_rating = COALESCE(EXCLUDED.peak_rating, players.ranked_v1_fixed_team_pulses.peak_rating),
                  wins = COALESCE(EXCLUDED.wins, players.ranked_v1_fixed_team_pulses.wins),
                  games = COALESCE(EXCLUDED.games, players.ranked_v1_fixed_team_pulses.games),
                  effect_created_at = EXCLUDED.effect_created_at,
                  effect_operation_id = EXCLUDED.effect_operation_id,
                  observed_at = EXCLUDED.observed_at
                WHERE (EXCLUDED.effect_created_at, EXCLUDED.effect_operation_id::text) >
                  (players.ranked_v1_fixed_team_pulses.effect_created_at,
                   players.ranked_v1_fixed_team_pulses.effect_operation_id::text)
                RETURNING brawlhalla_id
              `,
              ),
            )
          : []

        const fixedTeamApplied = teamResults.some((rows) => rows.length > 0)

        if (fixedTeamApplied && !oneVsOneApplied) {
          await sql`
            INSERT INTO players.ranked_v1_pulse_state (brawlhalla_id, checked_at, last_success_at)
            VALUES (${pulse.brawlhallaId}, ${observedAt}, ${observedAt})
            ON CONFLICT (brawlhalla_id) DO UPDATE SET
              checked_at = EXCLUDED.checked_at,
              last_success_at = EXCLUDED.last_success_at
          `
        }

        if (oneVsOneApplied || fixedTeamApplied) {
          return 'applied' as const
        }

        return !newerThanCanonical || pulse.oneVsOne !== null ? ('stale' as const) : ('no-op' as const)
      })
    },
  }
}

export type PostgresRankedPlayers = ReturnType<typeof createPostgresRankedPlayers>
