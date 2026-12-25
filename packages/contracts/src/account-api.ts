import { MAX_API_KEYS } from './limits'
import { z } from './zod'

const utcDateTime = z.iso
  .datetime({ offset: false })
  .regex(/Z$/, 'date-time must use the UTC Z suffix')
  .meta({ format: 'date-time' })

const count = z.int().min(0).max(2_147_483_647).meta({ format: 'int32' })

export const API_USAGE_DAYS = 30

// the parts of the api that count what an account uses, each with a daily limit of its own
const apiAreas = ['replays'] as const

// postgres can't store every control character, and none belongs in a name
const apiKeyNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^\P{Cc}*$/u)

// a key opens every part of the api. it is only known at the moment it is made, after that its first characters tell
// it apart
const accountApiKeySchema = z
  .object({
    id: z.uuid(),
    name: apiKeyNameSchema,
    prefix: z.string().regex(/^bt_[0-9A-Za-z]{5}$/),
    createdAt: utcDateTime,
    lastUsedAt: utcDateTime.nullable(),
  })
  .strict()

const dailyUseSchema = z.object({ day: z.iso.date(), used: count }).strict()

// all keys of an account share the limit, so a second key brings no second allowance. days are utc, oldest first, and
// today is the last one
const apiUsageSchema = z
  .object({
    area: z.enum(apiAreas),
    dailyLimit: count.min(1),
    recentDays: z.array(dailyUseSchema).min(1).max(API_USAGE_DAYS),
  })
  .strict()

export const accountApiSchema = z
  .object({ keys: z.array(accountApiKeySchema).max(MAX_API_KEYS), usage: z.array(apiUsageSchema) })
  .strict()

export const newApiKeyInputSchema = z.object({ name: apiKeyNameSchema }).strict()

export const createdApiKeySchema = z
  .object({ secret: z.string().regex(/^bt_[0-9A-Za-z]{32}$/), api: accountApiSchema })
  .strict()

export type AccountApiContract = z.infer<typeof accountApiSchema>
export type AccountApiKeyContract = z.infer<typeof accountApiKeySchema>
export type ApiUsageContract = z.infer<typeof apiUsageSchema>
