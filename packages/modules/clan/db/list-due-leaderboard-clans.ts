import type { Database } from '@brawltome/foundation'
import { and, asc, desc, eq, gte, inArray, isNull, lt, max, or, sql } from 'drizzle-orm'
import { union } from 'drizzle-orm/pg-core'
import type { ClanRefreshSection } from '../domain/refresh-section'
import { clans, leaderboardRanks, profileState, profiles, rosterState } from './tables'

export type DueClan = { clanId: number; sections: ClanRefreshSection[] }

export type DueClanRules = {
  profileStaleBefore: Date
  rosterStaleBefore: Date
  // a section checked after this rests, whether the check succeeded or not
  restedBefore: Date
  // a section that last answered before this is taken for broken and rests longer. so is one that never answered, once
  // the clan has been known since before this
  brokenBefore: Date
  brokenRestedBefore: Date
  // a section of a newer clan that never answered
  unansweredRestedBefore: Date
  // how many clans to take from the top of the all-time points, and as many by lifetime xp
  allTimeClans: number
  limit: number
}

type SectionState = typeof profileState | typeof rosterState

function isSectionDue(state: SectionState, staleBefore: Date, rules: DueClanRules) {
  const { restedBefore, brokenBefore, brokenRestedBefore, unansweredRestedBefore } = rules
  const isStale = or(isNull(state.lastSuccessAt), lt(state.lastSuccessAt, staleBefore))
  const answeredLately = gte(state.lastSuccessAt, brokenBefore)
  const isUnansweredNewClan = and(isNull(state.lastSuccessAt), gte(clans.createdAt, brokenBefore))

  const isRested = or(
    isNull(state.checkedAt),
    lt(state.checkedAt, brokenRestedBefore),
    and(isUnansweredNewClan, lt(state.checkedAt, unansweredRestedBefore)),
    and(answeredLately, lt(state.checkedAt, restedBefore)),
  )

  // null for a section that never answered and still rests
  return sql<boolean | null>`(${and(isStale, isRested)})`
}

// a clan can lead the all-time rankings and still be too quiet for the game's weekly one
function selectLeaderboardClans(database: Database, allTimeClans: number) {
  const newestBoard = database.db.select({ collectedOn: max(leaderboardRanks.collectedOn) }).from(leaderboardRanks)

  return union(
    database.db
      .select({ clanId: leaderboardRanks.clanId })
      .from(leaderboardRanks)
      .where(eq(leaderboardRanks.collectedOn, newestBoard)),
    database.db
      .select({ clanId: profiles.clanId })
      .from(profiles)
      .orderBy(sql`${profiles.guildPoints} DESC NULLS LAST`)
      .limit(allTimeClans),
    database.db
      .select({ clanId: profiles.clanId })
      .from(profiles)
      .orderBy(desc(profiles.clanLifetimeXp))
      .limit(allTimeClans),
  )
}

// clans of any of the rankings with a stale section, the longest unchecked first. a clan that keeps failing goes to the
// back that way, instead of holding up the others
export async function listDueLeaderboardClans(database: Database, rules: DueClanRules): Promise<DueClan[]> {
  const { profileStaleBefore, rosterStaleBefore, allTimeClans, limit } = rules
  const isProfileDue = isSectionDue(profileState, profileStaleBefore, rules)
  const isRosterDue = isSectionDue(rosterState, rosterStaleBefore, rules)
  const newestBoard = database.db.select({ collectedOn: max(leaderboardRanks.collectedOn) }).from(leaderboardRanks)
  const isOnNewestBoard = and(eq(leaderboardRanks.clanId, clans.clanId), eq(leaderboardRanks.collectedOn, newestBoard))

  // LEAST skips the null of a section that isn't due
  const oldestDueCheck = sql`LEAST(
    CASE WHEN ${isProfileDue} THEN COALESCE(${profileState.checkedAt}, '-infinity') END,
    CASE WHEN ${isRosterDue} THEN COALESCE(${rosterState.checkedAt}, '-infinity') END
  )`

  const rows = await database.db
    .select({ clanId: clans.clanId, isProfileDue, isRosterDue })
    .from(clans)
    .leftJoin(leaderboardRanks, isOnNewestBoard)
    .leftJoin(profileState, eq(profileState.clanId, clans.clanId))
    .leftJoin(rosterState, eq(rosterState.clanId, clans.clanId))
    .where(and(inArray(clans.clanId, selectLeaderboardClans(database, allTimeClans)), or(isProfileDue, isRosterDue)))
    .orderBy(asc(oldestDueCheck), asc(leaderboardRanks.rank), asc(clans.clanId))
    .limit(limit)

  return rows.map((row) => {
    const sections: ClanRefreshSection[] = []

    if (row.isProfileDue) {
      sections.push('profile')
    }

    if (row.isRosterDue) {
      sections.push('roster')
    }

    return { clanId: row.clanId, sections }
  })
}
