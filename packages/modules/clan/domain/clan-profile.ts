import type { ClanProvenance } from './provenance'

export type ClanSectionState = {
  checkedAt: Date | null
  checkProvenance: ClanProvenance
  lastSuccessAt: Date | null
  lastSuccessProvenance: ClanProvenance | null
}

export type ClanMember = {
  brawlhallaId: number
  name: string | null
  rank: string | null
  joinDate: Date | null
  xp: string
  guildPoints: string | null
}

// xp values are decimal strings, since they outgrow safe integers
export type ClanProfile = {
  clanId: number
  clanName: string
  clanCreateDate: Date
  clanXp: string
  clanLifetimeXp: string
  notice: string | null
  tags: string[] | null
  discordInviteCode: string | null
  guildPoints: string | null
  isRecruiting: boolean | null
  // a profile is only stored once it has been checked
  profile: ClanSectionState & { checkedAt: Date }
  // null until the roster is first checked
  roster: ClanSectionState | null
  members: ClanMember[]
}

export type PlayerClanMembership = {
  clanId: number
  clanName: string
  clanXp: string
  clanLifetimeXp: string
  personalXp: string
  // the clan's rank on the game's newest weekly board, null outside its top 2,000
  weekRank: number | null
}
