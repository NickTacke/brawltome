import { clanIdSchema, clanTierSchema, decimalLifetimeXpSchema, decimalXpSchema } from './clan'
import { brawlhallaIdSchema } from './player-reference'
import { z } from './zod'

export const clanBoardOrderSchema = z.enum(['lastWeek', 'allTime', 'xp', 'averageElo'])

const placeSchema = z.int().positive()
const countSchema = z.int().min(0)
const ratingSchema = z.int().min(0)

const topPlayerSchema = z
  .object({
    brawlhallaId: brawlhallaIdSchema,
    name: z.string().min(1).max(256).nullable(),
    rating: ratingSchema,
    // the name key of their main legend
    legend: z.string().min(1).nullable(),
  })
  .strict()

const clanBoardEntryShape = {
  // tied guilds share a place
  place: placeSchema,
  clanId: clanIdSchema,
  clanName: z.string().min(1).max(256),
  // the game's guild tier, from 1 up to the purple 5
  tier: clanTierSchema,
  memberCount: countSchema,
  memberLimit: countSchema,
  // the game's own ranks, null for a guild outside its top 2,000 of that week
  weekRank: placeSchema.nullable(),
  previousWeekRank: placeSchema.nullable(),
  lastWeekPoints: decimalXpSchema.nullable(),
  guildPoints: decimalXpSchema.nullable(),
  lifetimeXp: decimalLifetimeXpSchema,
  // of the members on this season's 1v1 ladder, null without any
  averageRating: ratingSchema.nullable(),
  ranks: z
    .object({
      valhallan: countSchema,
      diamond: countSchema,
      platinum: countSchema,
      gold: countSchema,
      silverOrLower: countSchema,
    })
    .strict(),
  topPlayer: topPlayerSchema.nullable(),
}

export const clanBoardInputSchema = z
  .object({ order: clanBoardOrderSchema, page: z.int().min(1).max(100_000) })
  .strict()

export const clanBoardSchema = z
  .object({
    page: z.int().min(1),
    pageSize: z.int().min(1),
    totalRows: countSchema,
    // of any guild, so a page can draw every guild's ranks on one scale
    mostRatedMembers: countSchema,
    entries: z.array(z.object(clanBoardEntryShape).strict()),
  })
  .strict()
  .meta({ id: 'ClanBoard' })

export const clanBoardFindCount = 7

export const clanBoardFindInputSchema = z
  .object({
    order: clanBoardOrderSchema,
    text: z
      .string()
      .trim()
      .min(1)
      .max(100)
      // postgres refuses the character in any text
      .refine((text) => !text.includes('\0'), 'Must not contain a NUL character'),
  })
  .strict()

export const clanBoardFindSchema = z
  .array(z.object({ ...clanBoardEntryShape, page: z.int().min(1) }).strict())
  .max(clanBoardFindCount)

export type ClanBoardOrder = z.infer<typeof clanBoardOrderSchema>
export type ClanBoardContract = z.infer<typeof clanBoardSchema>
export type ClanBoardFindContract = z.infer<typeof clanBoardFindSchema>
