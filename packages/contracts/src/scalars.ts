import { z } from './zod'

export const int32 = z.int().min(0).max(2_147_483_647).meta({ format: 'int32' })
export const positiveInt32 = int32.min(1)

export const utcDateTime = z.iso
  .datetime({ offset: false })
  .regex(/Z$/, 'date-time must use the UTC Z suffix')
  .meta({ format: 'date-time' })

export const visibleText = z
  .string()
  .min(1)
  .refine((value) => /[^\p{Separator}\p{Format}]/u.test(value))
