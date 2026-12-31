import { boardFindTextSchema } from './board-find'
import { clanIdSchema } from './clan'
import { legendReferenceSchema, namedPlayerSchema } from './players'
import { z } from './zod'

// what the public api says about guilds. like in players.ts a field is only ever added, so no answer is strict

export const clanBoardOrderSchema = z.enum(['thisWeek', 'lastWeek', 'allTime', 'xp', 'averageElo'])

export const maxGuildsPerPage = 100
export const lastGuildsPage = 10_000
export const maxFoundGuilds = 7

const countSchema = z.int().nonnegative()
const placeSchema = z.int().positive()
const timeSchema = z.iso.datetime()

const pointsSchema = z.number().nonnegative()

const guildSchema = z.object({
  id: z.int().positive(),
  name: z.string(),
  tier: z.int().min(1).max(5).describe("The game's guild tier, up to 5, the purple one"),
  memberCount: countSchema.nullable().describe('Null when we never saw its members'),
  memberLimit: countSchema.describe('How many its tier has room for'),
  guildPoints: pointsSchema.nullable().describe('Earned in all. Null when we never saw them'),
  lifetimeXp: pointsSchema.describe('Earned in all, from before the guild rework too'),
  lastWeek: z
    .object({
      rank: placeSchema.nullable().describe('Null for a guild not on it. Tied guilds share one'),
      previousRank: placeSchema.nullable().describe('The week before'),
      guildPoints: pointsSchema
        .nullable()
        .describe(
          'Earned that week. Null on Wednesday until we have counted it, and without a count from before and after',
        ),
    })
    .describe("The game's own weekly ranking of 2,000 guilds, for the last week that ended"),
  thisWeek: z
    .object({
      guildPoints: pointsSchema
        .nullable()
        .describe('Earned so far. Null until we have seen the guild this week, and without a count from its start'),
    })
    .describe('The guild week being played, which starts on Thursday at 09:00 UTC'),
  oneVsOne: z
    .object({
      averageRating: z.int().nullable().describe('Null without rated members'),
      ratedMembers: countSchema.describe(
        "How many of the members we know are on this season's ladder, which takes 10 games",
      ),
      tiers: z
        .object({
          valhallan: countSchema,
          diamond: countSchema,
          platinum: countSchema,
          gold: countSchema,
          silverOrLower: countSchema,
        })
        .describe('How many of them stand in each tier'),
      bestPlayer: namedPlayerSchema
        .extend({ mainLegend: legendReferenceSchema.nullable().describe('The legend they play most'), rating: z.int() })
        .nullable(),
    })
    .describe("Its members' 1v1 this season"),
  seenAt: timeSchema.nullable().describe('When we saw its points and XP. Null when that was before we kept the time'),
  membersSeenAt: timeSchema
    .nullable()
    .describe('When we saw its members. Null when that was before we kept the time, or never'),
})

const guildMemberSchema = namedPlayerSchema.extend({
  role: z.string().nullable().describe('`Leader`, `Officer`, `Member` or `Recruit`'),
  joinedAt: timeSchema.nullable(),
  xp: pointsSchema.describe('Earned for this guild'),
  guildPoints: pointsSchema.nullable().describe('Earned for this guild'),
})

const guildDetailSchema = guildSchema.extend({
  createdAt: timeSchema,
  message: z.string().nullable().describe('What the guild wrote about itself'),
  tags: z.array(z.string()).describe('Like `Ranked` or `English`'),
  discordInvite: z.string().nullable().describe('A link to its Discord server'),
  isRecruiting: z.boolean().nullable(),
  places: z
    .object({
      thisWeek: placeSchema.nullable().describe('Null until it has earned points this week'),
      allTime: placeSchema.nullable(),
      xp: placeSchema.nullable(),
      averageElo: placeSchema.nullable().describe('Null with fewer than 10 rated members'),
    })
    .describe('Its place in the other orders of the guild list'),
  members: z.array(guildMemberSchema).describe('Most XP first. Empty too when we never saw them'),
})

export const guildAnswerSchema = z.object({ guild: guildDetailSchema }).meta({ id: 'GuildAnswer' })

export const guildsAnswerSchema = z
  .object({
    order: clanBoardOrderSchema,
    guilds: countSchema.describe('How many are in this order'),
    page: placeSchema,
    pages: countSchema.describe('How many pages that makes'),
    standings: z
      .array(z.object({ place: placeSchema.describe('Tied guilds share one'), guild: guildSchema }))
      .describe('Best first. Empty past the last page'),
  })
  .meta({ id: 'GuildsAnswer' })

export const guildInputSchema = z.object({
  id: clanIdSchema.describe('Guild id, as in the game').meta({ examples: [1_083_041] }),
})

export const guildsInputSchema = z.object({
  order: clanBoardOrderSchema
    .optional()
    .describe('What to rank by: `lastWeek` when left out')
    .meta({ examples: ['allTime'] }),
  page: z.int().min(1).max(lastGuildsPage).optional().describe('From 1, which it is when left out'),
  perPage: z.int().min(1).max(maxGuildsPerPage).optional().describe('Up to 100, which it is when left out'),
})

// only our own site finds guilds by name, so this isn't in the docs
export const guildFindInputSchema = z
  .object({
    order: clanBoardOrderSchema,
    text: boardFindTextSchema,
  })
  .strict()

export const foundGuildsSchema = z
  .array(
    z.object({
      place: placeSchema,
      // its row in the order, from 1. places have gaps and ties, so only this says which page it is on
      position: placeSchema,
      guild: guildSchema,
    }),
  )
  .max(maxFoundGuilds)

export type ClanBoardOrder = z.infer<typeof clanBoardOrderSchema>
export type GuildContract = z.infer<typeof guildSchema>
export type GuildAnswerContract = z.infer<typeof guildAnswerSchema>
export type GuildDetailContract = GuildAnswerContract['guild']
export type FoundGuildsContract = z.infer<typeof foundGuildsSchema>
export type GuildsAnswerContract = z.infer<typeof guildsAnswerSchema>
