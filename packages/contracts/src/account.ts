import { brawlhallaIdSchema } from './player-reference'
import { z } from './zod'

export const accountSchema = z
  .object({
    id: z.string().uuid(),
    displayName: z.string().min(1).max(64),
    avatarUrl: z.string().url().nullable(),
    createdAt: z.string().datetime({ offset: false }),
  })
  .strict()

const primaryPlayerReferenceSchema = z
  .object({
    brawlhallaId: z.number().int().positive().safe(),
    name: z.string().min(1).max(64).nullable(),
  })
  .strict()

const primaryPlayerSchema = primaryPlayerReferenceSchema
  .extend({ verifiedAt: z.string().datetime({ offset: false }) })
  .strict()

const verificationAttemptBase = {
  id: z.string().uuid(),
  startedAt: z.string().datetime({ offset: false }),
}

const primaryPlayerVerificationAttemptSchema = z.discriminatedUnion('status', [
  z
    .object({
      ...verificationAttemptBase,
      status: z.literal('pending'),
      completedAt: z.null(),
      player: z.null(),
    })
    .strict(),
  z
    .object({
      ...verificationAttemptBase,
      status: z.literal('failed'),
      completedAt: z.string().datetime({ offset: false }),
      player: z.null(),
    })
    .strict(),
  z
    .object({
      ...verificationAttemptBase,
      status: z.literal('conflict'),
      completedAt: z.string().datetime({ offset: false }),
      player: primaryPlayerReferenceSchema.nullable(),
    })
    .strict(),
  z
    .object({
      ...verificationAttemptBase,
      status: z.literal('verified'),
      completedAt: z.string().datetime({ offset: false }),
      player: primaryPlayerReferenceSchema,
    })
    .strict(),
])

export const primaryPlayerVerificationStateSchema = z
  .object({
    primaryPlayer: primaryPlayerSchema.nullable(),
    attempts: z.array(primaryPlayerVerificationAttemptSchema),
  })
  .strict()

export const pinnedPlayerInputSchema = z.object({ brawlhallaId: brawlhallaIdSchema }).strict()

export const MAX_PINNED_PLAYERS = 20
// accounts that pinned more before the limit can still reorder all of them
const MAX_ORDERED_PINNED_PLAYERS = 100

export const pinnedPlayerOrderInputSchema = z
  .object({ brawlhallaIds: z.array(brawlhallaIdSchema).max(MAX_ORDERED_PINNED_PLAYERS) })
  .strict()
  .refine(
    ({ brawlhallaIds }) => new Set(brawlhallaIds).size === brawlhallaIds.length,
    'Pinned Player order cannot contain duplicates',
  )

export type AccountContract = z.infer<typeof accountSchema>
export type PrimaryPlayerVerificationStateContract = z.infer<typeof primaryPlayerVerificationStateSchema>

export function parsePrimaryPlayerVerificationStateOutput(value: unknown): PrimaryPlayerVerificationStateContract {
  return primaryPlayerVerificationStateSchema.parse(value)
}
