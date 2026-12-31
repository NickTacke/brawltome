import type { GuildContract, GuildDetailContract } from '@brawltome/contracts'
import { repairGarbledText } from '@brawltome/game-data/garbled-text'
import { legends } from '@brawltome/game-data/legends'
import { legendSlug, readableLegendName } from '@brawltome/game-data/reference-data'
import type { ClanBoardRow, ClanPlaces } from '../db/read-clan-board'
import type { ClanMember, ClanProfile } from '../domain/clan-profile'
import { tierOfClan } from '../domain/clan-tier'
import { discordInviteUrl } from '../domain/discord-invite'

type BestPlayer = GuildContract['oneVsOne']['bestPlayer']
type LegendReference = NonNullable<NonNullable<BestPlayer>['mainLegend']>

const legendByNameKey = new Map<string, LegendReference>(
  legends.map(({ heroId, displayName }) => [
    legendSlug(heroId, displayName),
    { id: heroId, name: readableLegendName(displayName) },
  ]),
)

// null too for a legend newer than our game data
function mainLegendOf(nameKey: string | null): LegendReference | null {
  return nameKey === null ? null : (legendByNameKey.get(nameKey) ?? null)
}

// points and xp are stored as exact decimals of any length. real ones are far below what a json number holds
function toNumber(points: string | null): number | null {
  return points === null ? null : Number(points)
}

// names and messages are stored as the game sent them
function readableName(name: string | null): string | null {
  return name === null ? null : repairGarbledText(name)
}

// without members and without a time we saw them, the guild isn't empty but unknown
function knownMemberCount(memberCount: number, seenAt: Date | null): number | null {
  return memberCount === 0 && seenAt === null ? null : memberCount
}

function mapBestPlayer({ topPlayerId, topPlayerName, topRating, topLegend }: ClanBoardRow): BestPlayer {
  if (topPlayerId === null || topRating === null) {
    return null
  }

  return {
    brawlhallaId: topPlayerId,
    name: readableName(topPlayerName),
    mainLegend: mainLegendOf(topLegend),
    rating: topRating,
  }
}

export function mapGuild(row: ClanBoardRow): GuildContract {
  const { valhallan, diamond, platinum, gold, silverOrLower } = row

  return {
    id: row.clanId,
    name: repairGarbledText(row.clanName),
    ...tierOfClan(row.clanXp),
    memberCount: knownMemberCount(row.memberCount, row.membersSeenAt),
    guildPoints: toNumber(row.guildPoints),
    lifetimeXp: Number(row.lifetimeXp),
    lastWeek: {
      rank: row.weekRank,
      previousRank: row.previousWeekRank,
      guildPoints: toNumber(row.lastWeekPoints),
    },
    thisWeek: { guildPoints: toNumber(row.thisWeekPoints) },
    oneVsOne: {
      averageRating: row.averageRating,
      ratedMembers: row.ratedMembers,
      tiers: { valhallan, diamond, platinum, gold, silverOrLower },
      bestPlayer: mapBestPlayer(row),
    },
    seenAt: row.seenAt?.toISOString() ?? null,
    membersSeenAt: row.membersSeenAt?.toISOString() ?? null,
  }
}

function mapMember(member: ClanMember): GuildDetailContract['members'][number] {
  return {
    brawlhallaId: member.brawlhallaId,
    name: readableName(member.name),
    role: member.rank,
    joinedAt: member.joinDate?.toISOString() ?? null,
    xp: Number(member.xp),
    guildPoints: toNumber(member.guildPoints),
  }
}

export function mapGuildDetail(row: ClanBoardRow, places: ClanPlaces, profile: ClanProfile): GuildDetailContract {
  const { notice, tags, discordInviteCode, isRecruiting, members, roster } = profile
  const membersSeenAt = roster?.lastSuccessAt ?? null

  return {
    ...mapGuild(row),
    memberCount: knownMemberCount(members.length, membersSeenAt),
    membersSeenAt: membersSeenAt?.toISOString() ?? null,
    createdAt: profile.clanCreateDate.toISOString(),
    // the game pads messages with spaces and line ends
    message: repairGarbledText(notice ?? '').trim() || null,
    tags: tags ?? [],
    discordInvite: discordInviteUrl(discordInviteCode),
    isRecruiting,
    places,
    members: members.map(mapMember),
  }
}
