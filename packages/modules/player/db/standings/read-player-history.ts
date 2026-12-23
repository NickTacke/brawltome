import type { LadderModeContract, SeasonStartContract } from '@brawltome/contracts'
import type { Database, Queryable } from '@brawltome/foundation'
import type { KnownPlayer } from '../../domain/player-names'
import { knownPlayer } from '../../domain/player-names'
import type { PlayerLadder } from '../../domain/player-standing'
import type { HistoryPoint, LadderPoints } from '../../domain/rating-history'
import { pointsSince, withoutRepeats, withRefreshes } from '../../domain/rating-history'
import type { SeasonSpan } from '../../domain/season-starts'
import { seasonSpan } from '../../domain/season-starts'
import { readStoredNames } from '../names/read-stored-names'

export type LadderHistory = LadderPoints & {
  mode: LadderModeContract
  // the other player of a 2v2 team, null in the other modes
  partner: KnownPlayer | null
}

export type PlayerHistoryInput = {
  brawlhallaId: number
  season: number
  since?: Date
  // every ladder of theirs without one
  mode?: LadderModeContract
}

type PointRow = {
  at: Date
  region: string | null
  rating: number
  peak_rating: number
  tier: string | null
  wins: number
  games: number
}

type LadderPointRow = PointRow & { ladder_index: number }

function historyPoint(row: PointRow, source: HistoryPoint['source']): HistoryPoint {
  return {
    at: row.at,
    region: row.region,
    rating: row.rating,
    peakRating: row.peak_rating,
    tier: row.tier,
    wins: row.wins,
    games: row.games,
    source,
  }
}

// a team that played this season was last seen after its start
async function readTeamLadders(sql: Queryable, brawlhallaId: number, span: SeasonSpan): Promise<PlayerLadder[]> {
  const teams = await sql<Array<{ partner_id: number }>>`
    SELECT CASE WHEN brawlhalla_id_one = ${brawlhallaId} THEN brawlhalla_id_two ELSE brawlhalla_id_one END AS partner_id
    FROM players.leaderboard_team_observations
    WHERE (brawlhalla_id_one = ${brawlhallaId} OR brawlhalla_id_two = ${brawlhallaId})
      AND observed_at >= ${span.startsAt}
    ORDER BY rating DESC, partner_id
  `

  return teams.map(({ partner_id }) => ({ mode: '2v2', partnerId: partner_id }))
}

async function readAskedLadders(
  sql: Queryable,
  { brawlhallaId, mode }: PlayerHistoryInput,
  span: SeasonSpan,
): Promise<PlayerLadder[]> {
  if (mode === '1v1' || mode === 'solo2v2') {
    return [{ mode, partnerId: null }]
  }

  const teams = await readTeamLadders(sql, brawlhallaId, span)

  return mode === '2v2' ? teams : [{ mode: '1v1', partnerId: null }, ...teams, { mode: 'solo2v2', partnerId: null }]
}

// how the history stores a ladder: a team has its lower id first, the other modes have 0 as the second one
function storedPair(brawlhallaId: number, partnerId: number | null): [one: number, two: number] {
  if (partnerId === null) {
    return [brawlhallaId, 0]
  }

  return [Math.min(brawlhallaId, partnerId), Math.max(brawlhallaId, partnerId)]
}

function readLadderPointRows(sql: Queryable, brawlhallaId: number, ladders: readonly PlayerLadder[], span: SeasonSpan) {
  const pairs = ladders.map(({ partnerId }) => storedPair(brawlhallaId, partnerId))

  return sql<LadderPointRow[]>`
    SELECT ladder.index::integer AS ladder_index, history.observed_at AS at, history.region, history.rating,
           history.peak_rating, history.tier, history.wins, history.games
    FROM unnest(
      ${ladders.map(({ mode }) => mode)}::text[],
      ${pairs.map(([one]) => one)}::integer[],
      ${pairs.map(([, two]) => two)}::integer[]
    ) WITH ORDINALITY AS ladder (mode, one, two, index)
    JOIN players.standing_history history
      ON history.brawlhalla_id_one = ladder.one
      AND history.brawlhalla_id_two = ladder.two
      AND history.mode = ladder.mode
    WHERE history.rating > 0
      AND history.observed_at >= ${span.startsAt}
      AND history.observed_at < COALESCE(${span.endsAt}::timestamptz, 'infinity')
    ORDER BY history.observed_at
  `
}

async function readRefreshPoints(sql: Queryable, brawlhallaId: number, span: SeasonSpan): Promise<HistoryPoint[]> {
  const rows = await sql<PointRow[]>`
    SELECT recorded_at AS at, NULL::text AS region, rating, peak_rating, tier, wins, games
    FROM players.ranked_rating_history
    WHERE brawlhalla_id = ${brawlhallaId}
      AND games > 0
      AND recorded_at >= ${span.startsAt}
      AND recorded_at < COALESCE(${span.endsAt}::timestamptz, 'infinity')
    ORDER BY recorded_at, source_order NULLS FIRST, id
  `

  return rows.map((row) => historyPoint(row, 'refresh'))
}

async function readSeasonPoints(
  sql: Queryable,
  brawlhallaId: number,
  ladders: readonly PlayerLadder[],
  span: SeasonSpan,
): Promise<Array<PlayerLadder & { points: HistoryPoint[] }>> {
  const hasOneVsOne = ladders.some(({ mode }) => mode === '1v1')

  const [rows, refreshes] = await Promise.all([
    readLadderPointRows(sql, brawlhallaId, ladders, span),
    hasOneVsOne ? readRefreshPoints(sql, brawlhallaId, span) : [],
  ])

  const rowsByLadder = Map.groupBy(rows, ({ ladder_index }) => ladder_index)

  return ladders.map((ladder, index) => {
    const points = withoutRepeats((rowsByLadder.get(index + 1) ?? []).map((row) => historyPoint(row, 'ladder')))

    return { ...ladder, points: ladder.mode === '1v1' ? withRefreshes(points, refreshes) : points }
  })
}

// 1v1 first, then their teams and solo queue. a ladder they didn't play that season is left out, one that didn't change
// since the asked time only has the point before it
export async function readPlayerHistory(
  database: Database,
  seasons: readonly SeasonStartContract[],
  input: PlayerHistoryInput,
): Promise<LadderHistory[]> {
  const span = seasonSpan(seasons, input.season)

  if (!span) {
    return []
  }

  return database.sql.begin('isolation level repeatable read read only', async (sql) => {
    const askedLadders = await readAskedLadders(sql, input, span)
    const ladders = await readSeasonPoints(sql, input.brawlhallaId, askedLadders, span)

    const shown = ladders
      .map(({ mode, partnerId, points }) => ({ mode, partnerId, ...pointsSince(points, input.since) }))
      .filter(({ before, points }) => before !== null || points.length > 0)

    const namesById = await readStoredNames(
      sql,
      shown.flatMap(({ partnerId }) => partnerId ?? []),
    )

    return shown.map(({ partnerId, ...ladder }) => ({
      ...ladder,
      partner: partnerId === null ? null : knownPlayer(partnerId, namesById),
    }))
  })
}
