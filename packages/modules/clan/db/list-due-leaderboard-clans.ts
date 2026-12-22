import type { Database } from '@brawltome/foundation'
import { and, asc, eq, isNull, lt, max, or, sql } from 'drizzle-orm'
import type { ClanRefreshSection } from '../domain/refresh-section'
import { leaderboardRanks, profileState, rosterState } from './tables'

export type DueClan = { clanId: number; sections: ClanRefreshSection[] }

export type DueClanRules = {
  profileStaleBefore: Date
  rosterStaleBefore: Date
  // a section checked after this rests, whether the check succeeded or not
  restedBefore: Date
  limit: number
}

type SectionState = typeof profileState | typeof rosterState

function isSectionDue(state: SectionState, staleBefore: Date, restedBefore: Date) {
  const isStale = or(isNull(state.lastSuccessAt), lt(state.lastSuccessAt, staleBefore))
  const isRested = or(isNull(state.checkedAt), lt(state.checkedAt, restedBefore))

  return sql<boolean>`(${and(isStale, isRested)})`
}

// clans of the newest board with a stale section, the longest unchecked first. a clan that keeps failing goes to the
// back that way, instead of holding up the others
export async function listDueLeaderboardClans(database: Database, rules: DueClanRules): Promise<DueClan[]> {
  const { profileStaleBefore, rosterStaleBefore, restedBefore, limit } = rules
  const isProfileDue = isSectionDue(profileState, profileStaleBefore, restedBefore)
  const isRosterDue = isSectionDue(rosterState, rosterStaleBefore, restedBefore)
  const newestBoard = database.db.select({ collectedOn: max(leaderboardRanks.collectedOn) }).from(leaderboardRanks)

  // LEAST skips the null of a section that isn't due
  const oldestDueCheck = sql`LEAST(
    CASE WHEN ${isProfileDue} THEN COALESCE(${profileState.checkedAt}, '-infinity') END,
    CASE WHEN ${isRosterDue} THEN COALESCE(${rosterState.checkedAt}, '-infinity') END
  )`

  const rows = await database.db
    .select({ clanId: leaderboardRanks.clanId, isProfileDue, isRosterDue })
    .from(leaderboardRanks)
    .leftJoin(profileState, eq(profileState.clanId, leaderboardRanks.clanId))
    .leftJoin(rosterState, eq(rosterState.clanId, leaderboardRanks.clanId))
    .where(and(eq(leaderboardRanks.collectedOn, newestBoard), or(isProfileDue, isRosterDue)))
    .orderBy(asc(oldestDueCheck), asc(leaderboardRanks.rank), asc(leaderboardRanks.clanId))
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
