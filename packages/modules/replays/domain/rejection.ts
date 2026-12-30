import { replayUploadRejectionSchema } from '@brawltome/contracts'
import type { z } from 'zod'

export type ReplayRejection = z.infer<typeof replayUploadRejectionSchema>

// a stored upload's rejection code as the contracts name it; a code they don't know reads as none
export function storedRejection(code: string | null): ReplayRejection | null {
  const parsed = replayUploadRejectionSchema.safeParse(code)

  return parsed.success ? parsed.data : null
}

// the worker may play the file's patch by now, or be well again, and a private match may be public by now. any other
// refusal of a stored upload would come out the same
const passingRefusals: ReadonlySet<ReplayRejection | null> = new Set([
  'patch-not-supported',
  'worker-error',
  'not-your-match',
])

// never stored, since the account only had too many at the time
const limitRefusals: ReadonlySet<ReplayRejection | null> = new Set(['too-many-pending', 'daily-limit'])

export function isPassingRefusal(rejection: ReplayRejection | null): boolean {
  return passingRefusals.has(rejection)
}

// whether the same file may get through later
export function canSendAgain(rejection: ReplayRejection | null): boolean {
  return isPassingRefusal(rejection) || limitRefusals.has(rejection)
}
