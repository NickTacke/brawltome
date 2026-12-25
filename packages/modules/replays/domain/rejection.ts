import { replayUploadRejectionSchema } from '@brawltome/contracts'
import type { z } from 'zod'

export type ReplayRejection = z.infer<typeof replayUploadRejectionSchema>

// a stored upload's rejection code as the contracts name it; a code they don't know reads as none
export function storedRejection(code: string | null): ReplayRejection | null {
  const parsed = replayUploadRejectionSchema.safeParse(code)

  return parsed.success ? parsed.data : null
}
