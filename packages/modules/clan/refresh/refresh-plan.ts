import type { ClanRefreshSection } from '../domain/refresh-section'

export const clanRefreshTtlMs = 60 * 60 * 1_000

export type ClanRefreshPlan = {
  staleSections: ClanRefreshSection[]
  dedupeKey: string
}

type StoredClanSections = {
  profile: { lastSuccessAt: Date | null }
  roster: { lastSuccessAt: Date | null } | null
} | null

function toEpochMs(value: Date | null | undefined): number {
  return value?.getTime() ?? 0
}

function isMissingOrOlderThanTtl(value: Date | null | undefined, now: number): boolean {
  return !value || now - value.getTime() > clanRefreshTtlMs
}

// null when both sections succeeded within the last hour
export function planClanRefresh(clanId: number, stored: StoredClanSections, now: number): ClanRefreshPlan | null {
  const staleSections: ClanRefreshSection[] = []

  if (isMissingOrOlderThanTtl(stored?.profile.lastSuccessAt, now)) {
    staleSections.push('profile')
  }

  if (isMissingOrOlderThanTtl(stored?.roster?.lastSuccessAt, now)) {
    staleSections.push('roster')
  }

  if (staleSections.length === 0) {
    return null
  }

  const dedupeKey = [
    'clan',
    clanId,
    `profile:${toEpochMs(stored?.profile.lastSuccessAt)}`,
    `roster:${toEpochMs(stored?.roster?.lastSuccessAt)}`,
    `sections:${staleSections.join(',')}`,
  ].join(':')

  return { staleSections, dedupeKey }
}
