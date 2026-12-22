import { brawlhallaIdSchema } from './player-reference'
import { discordUserIdSchema, refreshOutcomeSchema } from './refresh-outcome'
import { z } from './zod'

export const clanIdSchema = z.number().int().positive().max(2_147_483_647)
export const decimalXpSchema = z.string().regex(/^(0|[1-9]\d{0,39})$/)
export const decimalLifetimeXpSchema = z.string().regex(/^(0|[1-9]\d{0,40})$/)
export const clanTierSchema = z.int().min(1).max(5)
const dateTimeSchema = z.iso.datetime({ offset: false })

const provenanceSchema = z
  .object({
    source: z.enum(['v1-guild-stats', 'v1-guild-members', 'legacy-import']),
    outcome: z.enum(['success', 'ambiguous-failure', 'admission-limited', 'source-rate-limited', 'legacy-unknown']),
    legacyTimestamp: dateTimeSchema.optional(),
  })
  .strict()

const sectionSchema = z
  .object({
    checkedAt: dateTimeSchema.nullable(),
    checkProvenance: provenanceSchema,
    lastSuccessAt: dateTimeSchema.nullable(),
    lastSuccessProvenance: provenanceSchema.nullable(),
  })
  .strict()

const clanMemberSchema = z
  .object({
    brawlhallaId: brawlhallaIdSchema,
    name: z.string().min(1).max(256).nullable(),
    rank: z.string().min(1).max(64).nullable(),
    joinDate: dateTimeSchema.nullable(),
    xp: decimalXpSchema,
    guildPoints: decimalXpSchema.nullable(),
  })
  .strict()

const clanProfileShape = {
  clanId: clanIdSchema,
  clanName: z.string().min(1).max(256),
  clanCreateDate: dateTimeSchema,
  clanXp: decimalXpSchema,
  clanLifetimeXp: decimalLifetimeXpSchema,
  notice: z.string().nullable(),
  tags: z.array(z.string()).nullable(),
  discordInviteCode: z.string().nullable(),
  guildPoints: decimalXpSchema.nullable(),
  isRecruiting: z.boolean().nullable(),
  profile: sectionSchema,
  roster: sectionSchema.nullable(),
  members: z.array(clanMemberSchema),
}

export const clanProfileSchema = z.object(clanProfileShape).strict().meta({ id: 'ClanProfile' })

export const nullableClanProfileSchema = clanProfileSchema.nullable()

const clanRankSchema = z.number().int().positive().nullable()

// optional while a release that doesn't send them yet can still answer
const clanBadgeShape = {
  // the game's guild tier, from 1 up to the purple 5
  tier: clanTierSchema.optional(),
  // the game's own rank of last week, null for a guild outside its top 2,000
  weekRank: clanRankSchema.optional(),
}

export const playerClanMembershipSchema = z
  .object({ clanId: clanIdSchema, clanName: z.string().min(1).max(256), ...clanBadgeShape })
  .strict()

export const clanStandingSchema = z
  .object({
    guildPointsRank: clanRankSchema,
    lifetimeXpRank: clanRankSchema,
    // guild points earned last week, null until two weekly snapshots a week apart exist
    lastWeekPoints: decimalXpSchema.nullable(),
    // among those points, while weekRank is the game's own
    lastWeekRank: clanRankSchema,
    ...clanBadgeShape,
  })
  .strict()
export const clanByIdInputSchema = z.object({ id: clanIdSchema }).strict()
export const rankedClanListInputSchema = z.object({ page: z.int().min(1).max(100_000) }).strict()

const rankedClanSchema = z
  .object({
    rank: clanRankSchema,
    clanId: clanIdSchema,
    clanName: z.string().min(1).max(256),
    guildPoints: decimalXpSchema.nullable(),
    lifetimeXp: decimalLifetimeXpSchema,
    memberCount: z.int().min(0),
    tier: clanBadgeShape.tier,
  })
  .strict()

export const rankedClanListSchema = z
  .object({
    page: z.int().min(1),
    pageSize: z.int().min(1),
    hasMore: z.boolean(),
    totalRows: z.int().min(0),
    entries: z.array(rankedClanSchema),
  })
  .strict()
  .meta({ id: 'RankedClanList' })
export const clanRefreshInputSchema = z
  .object({
    id: clanIdSchema,
    turnstileToken: z.string().max(2_048).optional(),
  })
  .strict()
export const discordClanRefreshInputSchema = z
  .object({
    id: clanIdSchema,
    discordUserId: discordUserIdSchema,
  })
  .strict()
export const clanRefreshResponseSchema = z
  .object({ clan: z.object(clanProfileShape).strict().nullable(), refresh: refreshOutcomeSchema })
  .strict()
  .meta({ id: 'ClanRefreshResponse' })

export type ClanProfileContract = z.infer<typeof clanProfileSchema>
export type ClanStandingContract = z.infer<typeof clanStandingSchema>
export type ClanMembershipContract = z.infer<typeof playerClanMembershipSchema>
export type RankedClanListContract = z.infer<typeof rankedClanListSchema>
export type ClanRefreshInputContract = z.infer<typeof clanRefreshInputSchema>
export type ClanRefreshResponseContract = z.infer<typeof clanRefreshResponseSchema>
