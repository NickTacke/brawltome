import type { Database } from '@brawltome/foundation'
import { and, asc, eq, gte, notInArray } from 'drizzle-orm'
import type { SectionRestRules } from './section-due'
import { isSectionDue } from './section-due'
import { clans, profileState } from './tables'

export type DueQuietClanRules = SectionRestRules & {
  profileStaleBefore: Date
  // a clan that hasn't answered since this is left to the weekly snapshot
  answeredAfter: Date
  // due for the rankings already
  exceptClanIds: number[]
  limit: number
}

// the clans of no ranking whose profile is stale, the longest unchecked first
export async function listDueQuietClanIds({ db }: Database, rules: DueQuietClanRules): Promise<number[]> {
  const { profileStaleBefore, answeredAfter, exceptClanIds, limit } = rules

  const rows = await db
    .select({ clanId: clans.clanId })
    .from(clans)
    .innerJoin(profileState, eq(profileState.clanId, clans.clanId))
    .where(
      and(
        isSectionDue(profileState, profileStaleBefore, rules),
        gte(profileState.lastSuccessAt, answeredAfter),
        notInArray(clans.clanId, exceptClanIds),
      ),
    )
    .orderBy(asc(profileState.checkedAt), asc(clans.clanId))
    .limit(limit)

  return rows.map(({ clanId }) => clanId)
}
