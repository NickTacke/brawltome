import type { GuildContract, GuildDetailContract, GuildsAnswerContract } from '@brawltome/contracts'
import type { GuildBoardPage, GuildStanding } from '../src/server/guild-board'

const seenAt = '2026-12-22T09:00:00.000Z'

export function guildMember(
  brawlhallaId: number,
  overrides: Partial<GuildDetailContract['members'][number]> = {},
): GuildDetailContract['members'][number] {
  return {
    brawlhallaId,
    name: `Player${brawlhallaId}`,
    role: 'Member',
    joinedAt: null,
    xp: 0,
    guildPoints: null,
    ...overrides,
  }
}

export function guildDetail(overrides: Partial<GuildDetailContract> = {}): GuildDetailContract {
  return {
    ...listedGuild(1),
    id: 77,
    name: 'Valhalla',
    createdAt: '2020-01-01T00:00:00.000Z',
    message: null,
    tags: [],
    discordInvite: null,
    isRecruiting: false,
    places: { thisWeek: 2, allTime: 3, xp: 9, averageElo: null },
    members: [],
    ...overrides,
  }
}

export function listedGuild(place: number, overrides: Partial<GuildContract> = {}): GuildContract {
  return {
    id: place * 10,
    name: `Guild${place}`,
    tier: 5,
    memberCount: 150,
    memberLimit: 200,
    guildPoints: 34_500_000,
    lifetimeXp: 123_400_000,
    lastWeek: { rank: place, previousRank: place + 3, guildPoints: 100_000 - place },
    thisWeek: { guildPoints: 50_000 - place },
    oneVsOne: {
      averageRating: 1654,
      ratedMembers: 40,
      tiers: { valhallan: 1, diamond: 4, platinum: 10, gold: 20, silverOrLower: 5 },
      bestPlayer: {
        brawlhallaId: place,
        name: `Player${place}`,
        mainLegend: { id: 3, name: 'Bödvar' },
        rating: 2400,
      },
    },
    seenAt,
    membersSeenAt: seenAt,
    ...overrides,
  }
}

type PageShape = { page: number; rowCount: number; guilds: number }

// what the api answers. places count on from the page's first row
export function guildsAnswer({ page, rowCount, guilds }: PageShape): GuildsAnswerContract {
  const firstPlace = (page - 1) * 30 + 1

  return {
    order: 'lastWeek',
    guilds,
    page,
    pages: Math.ceil(guilds / 30),
    standings: Array.from({ length: rowCount }, (_, index) => {
      const place = firstPlace + index

      return { place, guild: listedGuild(place) }
    }),
  }
}

export function guildStanding(place: number, overrides: Partial<GuildContract> = {}): GuildStanding {
  return { place, guild: listedGuild(place, overrides), bestPlayerLegend: 'bodvar', bestPlayerSkinId: null }
}

// what the page gets
export function guildBoardPage(shape: PageShape): GuildBoardPage {
  const { guilds, standings } = guildsAnswer(shape)

  return {
    guilds,
    standings: standings.map((standing) => ({ ...standing, bestPlayerLegend: 'bodvar', bestPlayerSkinId: null })),
  }
}
