import type { GuildDetailContract } from '@brawltome/contracts'

export type Member = GuildDetailContract['members'][number]
// what we know of a member's 1v1, from the newest season we saw them play
export type MemberSummary = {
  brawlhallaId: number
  rating: number | null
  wins: number
  games: number
  seenAt: string | null
  mainLegend: string | null
  // worn last on that legend
  lastSkinId: number | null
}
export type RoleGroup = 'leader' | 'officer' | 'member' | 'recruit'
export type RoleFilter = RoleGroup | 'all'
export type SortKey = 'xp' | 'elo' | 'name' | 'role' | 'joined'
export type RosterSort = { key: SortKey; descending: boolean }
export type RankedMember = Member & {
  placement: number
  displayName: string
  roleGroup: RoleGroup
  mainLegend: string | null
  lastSkinId: number | null
  elo: number | null
}

export const roleGroups: Array<{ group: RoleGroup; label: string }> = [
  { group: 'leader', label: 'Leader' },
  { group: 'officer', label: 'Officers' },
  { group: 'member', label: 'Members' },
  { group: 'recruit', label: 'Recruits' },
]

const roleOrder: Record<RoleGroup, number> = { leader: 4, officer: 3, member: 2, recruit: 1 }

function toRoleGroup(role: string | null): RoleGroup {
  const normalizedRole = role?.toLowerCase()

  if (normalizedRole === 'leader' || normalizedRole === 'officer' || normalizedRole === 'recruit') {
    return normalizedRole
  }

  return 'member'
}

function displayNameOf(member: Member): string {
  return member.name?.trim() || `Player ${member.brawlhallaId}`
}

// by XP placement, highest first
export function rankMembers(members: Member[], summaries: MemberSummary[]): RankedMember[] {
  const summaryById = new Map(summaries.map((summary) => [summary.brawlhallaId, summary]))
  const byXp = [...members].sort((left, right) => right.xp - left.xp)

  return byXp.map((member, index) => {
    const summary = summaryById.get(member.brawlhallaId)

    return {
      ...member,
      placement: index + 1,
      displayName: displayNameOf(member),
      roleGroup: toRoleGroup(member.role),
      mainLegend: summary?.mainLegend ?? null,
      lastSkinId: summary?.lastSkinId ?? null,
      elo: summary?.rating ?? null,
    }
  })
}

export function countByRole(members: RankedMember[]): Record<RoleGroup, number> {
  const counts: Record<RoleGroup, number> = { leader: 0, officer: 0, member: 0, recruit: 0 }

  for (const member of members) {
    counts[member.roleGroup] += 1
  }

  return counts
}

// at most three by guild points, ties go to the higher XP placement
export function topContributors(members: RankedMember[]): RankedMember[] {
  const sorted = [...members].sort((left, right) => {
    const byPoints = (right.guildPoints ?? 0) - (left.guildPoints ?? 0)

    return byPoints || left.placement - right.placement
  })

  return sorted.slice(0, 3)
}

export function filterMembers(members: RankedMember[], role: RoleFilter, search: string): RankedMember[] {
  const needle = search.trim().toLowerCase()

  return members.filter((member) => {
    const matchesRole = role === 'all' || member.roleGroup === role

    const matchesSearch =
      member.displayName.toLowerCase().includes(needle) || String(member.brawlhallaId).includes(needle)

    return matchesRole && matchesSearch
  })
}

function joinedTime(member: RankedMember): number {
  return member.joinedAt ? new Date(member.joinedAt).getTime() : Number.POSITIVE_INFINITY
}

function compareMembers(left: RankedMember, right: RankedMember, key: SortKey): number {
  if (key === 'name') {
    return left.displayName.localeCompare(right.displayName)
  }

  if (key === 'joined') {
    return joinedTime(left) - joinedTime(right)
  }

  if (key === 'elo') {
    return (left.elo ?? -1) - (right.elo ?? -1)
  }

  if (key === 'role') {
    return roleOrder[left.roleGroup] - roleOrder[right.roleGroup] || right.placement - left.placement
  }

  return right.placement - left.placement
}

export function sortMembers(members: RankedMember[], sort: RosterSort): RankedMember[] {
  const direction = sort.descending ? -1 : 1

  return [...members].sort((left, right) => direction * compareMembers(left, right, sort.key))
}
