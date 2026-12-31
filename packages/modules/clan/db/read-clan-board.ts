import type { ClanBoardOrder } from '@brawltome/contracts'
import type { Database, Queryable } from '@brawltome/foundation'
import type { BoardFind } from '../domain/board-find'
import { runningGuildWeek } from '../domain/guild-week'
import { lastWeekPoints } from './last-week-points'
import { newestBoardRanks } from './newest-board-ranks'
import { thisWeekPoints } from './this-week-points'

export type ClanBoardRow = {
  position: number
  place: number
  clanId: number
  clanName: string
  clanXp: string
  memberCount: number
  weekRank: number | null
  previousWeekRank: number | null
  lastWeekPoints: string | null
  thisWeekPoints: string | null
  guildPoints: string | null
  lifetimeXp: string
  averageRating: number | null
  ratedMembers: number
  valhallan: number
  diamond: number
  platinum: number
  gold: number
  silverOrLower: number
  topPlayerId: number | null
  topPlayerName: string | null
  topRating: number | null
  topLegend: string | null
  seenAt: Date | null
  membersSeenAt: Date | null
}

type Fragment = ReturnType<Queryable>

// a guild with fewer players on the ladder would lead the board with one good player
const averageEloMinimumMembers = 10

// the guilds an order ranks, each with its place. last week keeps the game's own ranks, with their gaps and ties. now
// says which week is this week, with only the guilds that have earned something in it
function rankedClans(sql: Queryable, order: ClanBoardOrder, now: Date): Fragment {
  switch (order) {
    case 'thisWeek':
      return sql`
        SELECT clan_id, rank() OVER (ORDER BY points DESC) AS place
        FROM (${thisWeekPoints(sql, runningGuildWeek(now))}) AS this_week WHERE points > 0
      `
    case 'lastWeek':
      return sql`SELECT clan_id, rank AS place FROM (${newestBoardRanks(sql)}) AS week`
    case 'allTime':
      return sql`
        SELECT clan_id, rank() OVER (ORDER BY guild_points DESC) AS place
        FROM clans.profiles WHERE guild_points IS NOT NULL
      `
    case 'xp':
      return sql`SELECT clan_id, rank() OVER (ORDER BY clan_lifetime_xp DESC) AS place FROM clans.profiles`
    case 'averageElo':
      return sql`
        SELECT clan_id, rank() OVER (ORDER BY average_rating DESC) AS place
        FROM clans.ratings
        JOIN clans.profiles USING (clan_id)
        WHERE rated_members >= ${averageEloMinimumMembers}
      `
  }
}

// position counts the rows, so a page can be cut where places have gaps or ties. a guild whose profile was never fetched
// has no name to show yet
function placedClans(sql: Queryable, order: ClanBoardOrder, now: Date): Fragment {
  return sql`
    SELECT ranked.clan_id, ranked.place::integer AS place,
           (row_number() OVER (ORDER BY ranked.place, ranked.clan_id))::integer AS position
    FROM (${rankedClans(sql, order, now)}) AS ranked
    JOIN clans.profiles USING (clan_id)
  `
}

// picked is a query for the rows to read: their clan_id, place and position, and the listing number they come back in.
// a best player who has left the guild since it was rated isn't shown
function readRows(sql: Queryable, picked: Fragment, now: Date): Promise<ClanBoardRow[]> {
  return sql<ClanBoardRow[]>`
    WITH picked AS MATERIALIZED (${picked}),
    week AS (${newestBoardRanks(sql)}),
    last_week AS (${lastWeekPoints(sql)}),
    this_week AS (${thisWeekPoints(sql, runningGuildWeek(now))})
    SELECT
      picked.position,
      picked.place,
      clan.clan_id AS "clanId",
      clan.clan_name AS "clanName",
      clan.clan_xp::text AS "clanXp",
      (SELECT count(*)::integer FROM clans.members AS member WHERE member.clan_id = clan.clan_id) AS "memberCount",
      week.rank AS "weekRank",
      week.previous_rank AS "previousWeekRank",
      last_week.points::text AS "lastWeekPoints",
      this_week.points::text AS "thisWeekPoints",
      clan.guild_points::text AS "guildPoints",
      clan.clan_lifetime_xp::text AS "lifetimeXp",
      rated.average_rating AS "averageRating",
      COALESCE(rated.rated_members, 0) AS "ratedMembers",
      COALESCE(rated.valhallan, 0) AS valhallan,
      COALESCE(rated.diamond, 0) AS diamond,
      COALESCE(rated.platinum, 0) AS platinum,
      COALESCE(rated.gold, 0) AS gold,
      COALESCE(rated.silver_or_lower, 0) AS "silverOrLower",
      top_player.brawlhalla_id AS "topPlayerId",
      top_player.name AS "topPlayerName",
      rated.top_rating AS "topRating",
      rated.top_legend AS "topLegend",
      state.last_success_at AS "seenAt",
      roster.last_success_at AS "membersSeenAt"
    FROM picked
    JOIN clans.profiles AS clan USING (clan_id)
    LEFT JOIN clans.profile_state AS state USING (clan_id)
    LEFT JOIN clans.roster_state AS roster USING (clan_id)
    LEFT JOIN week USING (clan_id)
    LEFT JOIN last_week USING (clan_id)
    LEFT JOIN this_week USING (clan_id)
    LEFT JOIN clans.ratings AS rated USING (clan_id)
    LEFT JOIN clans.members AS top_player
      ON top_player.clan_id = clan.clan_id AND top_player.brawlhalla_id = rated.top_player_id
    ORDER BY picked.listing
  `
}

type PageInput = { order: ClanBoardOrder; page: number; pageSize: number; now: Date }

// the total and the page come from one snapshot
export async function readClanBoardPage(database: Database, { order, page, pageSize, now }: PageInput) {
  return database.sql.begin('isolation level repeatable read read only', async (transaction) => {
    const [total] = await transaction<Array<{ totalRows: number }>>`
      SELECT count(*)::integer AS "totalRows" FROM (${placedClans(transaction, order, now)}) AS placed
    `

    const rows = await readRows(
      transaction,
      transaction`
        SELECT clan_id, place, position, position AS listing FROM (${placedClans(transaction, order, now)}) AS placed
        ORDER BY position LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
      `,
      now,
    )

    return { totalRows: total?.totalRows ?? 0, rows: [...rows] }
  })
}

export type ClanPlaces = {
  thisWeek: number | null
  allTime: number | null
  xp: number | null
  averageElo: number | null
}

// one guild as its row on a board shows it, with its place in the orders of our own. null when its profile was never
// fetched
export async function readClanOnBoards(
  database: Database,
  clanId: number,
  now: Date,
): Promise<{ row: ClanBoardRow; places: ClanPlaces } | null> {
  return database.sql.begin('isolation level repeatable read read only', async (transaction) => {
    const [row] = await readRows(
      transaction,
      transaction`SELECT ${clanId}::integer AS clan_id, 0 AS place, 0 AS position, 0 AS listing`,
      now,
    )

    if (!row) {
      return null
    }

    const placeIn = (order: ClanBoardOrder) => transaction`
      (SELECT place::integer FROM (${rankedClans(transaction, order, now)}) AS ranked WHERE clan_id = ${clanId})
    `

    const [places = { thisWeek: null, allTime: null, xp: null, averageElo: null }] = await transaction<ClanPlaces[]>`
      SELECT ${placeIn('thisWeek')} AS "thisWeek", ${placeIn('allTime')} AS "allTime", ${placeIn('xp')} AS xp,
             ${placeIn('averageElo')} AS "averageElo"
    `

    return { row, places }
  })
}

type FindInput = { order: ClanBoardOrder; find: BoardFind; limit: number; now: Date }

// the guild at the asked place first, then names from the top of the board down. a place nobody has gives the next one
export async function findOnClanBoard(
  { sql }: Database,
  { order, find, limit, now }: FindInput,
): Promise<ClanBoardRow[]> {
  const rows = await readRows(
    sql,
    sql`
      WITH placed AS MATERIALIZED (${placedClans(sql, order, now)}),
      asked AS (SELECT min(place) AS place FROM placed WHERE place >= ${find.place}::integer)
      SELECT placed.clan_id, placed.place, placed.position,
             row_number() OVER (
               ORDER BY placed.place IS NOT DISTINCT FROM asked.place DESC, placed.position
             ) AS listing
      FROM placed
      CROSS JOIN asked
      JOIN clans.profiles USING (clan_id)
      WHERE placed.place = asked.place OR strpos(lower(clan_name), lower(${find.name})) > 0
      ORDER BY listing
      LIMIT ${limit}
    `,
    now,
  )

  return [...rows]
}
