import { z } from './zod'

const utcDateTime = z.iso
  .datetime({ offset: false })
  .regex(/Z$/, 'date-time must use the UTC Z suffix')
  .meta({ format: 'date-time' })

const count = z.int().min(0).max(2_147_483_647).meta({ format: 'int32' })

// the key itself is only known at the moment it is made, after that its first characters tell it apart
const accountApiKeySchema = z
  .object({
    prefix: z.string().regex(/^bt_[0-9A-Za-z]{5}$/),
    createdAt: utcDateTime,
    filesToday: count,
    dailyFileLimit: count.min(1),
  })
  .strict()

export const accountApiKeyStateSchema = z.object({ apiKey: accountApiKeySchema.nullable() }).strict()

export const createdAccountApiKeySchema = z
  .object({ key: z.string().regex(/^bt_[0-9A-Za-z]{32}$/), apiKey: accountApiKeySchema })
  .strict()

export type AccountApiKeyContract = z.infer<typeof accountApiKeySchema>
export type AccountApiKeyStateContract = z.infer<typeof accountApiKeyStateSchema>
export type CreatedAccountApiKeyContract = z.infer<typeof createdAccountApiKeySchema>
