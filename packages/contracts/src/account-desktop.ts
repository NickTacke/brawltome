import { utcDateTime } from './scalars'
import { z } from './zod'

// as the visitor has it in the address, or typed it. one that can't be a code answers like an expired link
export const desktopLinkCodeInputSchema = z.object({ code: z.string().max(64) }).strict()

const foundLinkSchema = z
  .object({
    // claimed: the app has its token
    status: z.enum(['waiting', 'approved', 'denied', 'claimed']),
    userCode: z.string().regex(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/),
    deviceName: z.string().min(1).max(64),
    expiresAt: utcDateTime,
  })
  .strict()

// expired also when there never was such a link
export const desktopLinkViewSchema = z.discriminatedUnion('status', [
  foundLinkSchema,
  z.object({ status: z.literal('expired') }).strict(),
])

// alreadyApproved: by this account or another one, and nothing changed
export const approvedDesktopLinkSchema = z
  .object({ outcome: z.enum(['approved', 'alreadyApproved', 'expired']) })
  .strict()

export const deniedDesktopLinkSchema = z.object({ outcome: z.enum(['denied', 'alreadyApproved', 'expired']) }).strict()

const signedInPcSchema = z
  .object({
    tokenId: z.uuid(),
    deviceName: z.string().min(1).max(64),
    createdAt: utcDateTime,
    lastUsedAt: utcDateTime,
  })
  .strict()

export const signedInPcsSchema = z.array(signedInPcSchema)

export const signOutPcInputSchema = z.object({ tokenId: z.uuid() }).strict()

export const signedOutPcSchema = z.object({ isSignedOut: z.boolean() }).strict()

export type DesktopLinkViewContract = z.infer<typeof desktopLinkViewSchema>
export type SignedInPcContract = z.infer<typeof signedInPcSchema>
