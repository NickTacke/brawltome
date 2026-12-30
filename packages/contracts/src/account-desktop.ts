import { utcDateTime } from './scalars'
import { z } from './zod'

// as the visitor has it in the address, or typed it. one that can't be a code answers like an expired link
export const desktopLinkCodeInputSchema = z.object({ code: z.string().max(64) }).strict()

// with the account the page showed, as the visitor may have signed in to another one since
export const approveDesktopLinkInputSchema = desktopLinkCodeInputSchema.extend({ accountId: z.uuid() })

const foundLinkSchema = z
  .object({
    // claimed: the app has its token
    status: z.enum(['waiting', 'approved', 'denied', 'claimed']),
    userCode: z.string().regex(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/),
    deviceName: z.string().min(1).max(64),
    expiresAt: utcDateTime,
  })
  .strict()

// takenByAnother: another account approved it, so the app is signed in to that one. expired also when there never was
// such a link
export const desktopLinkViewSchema = z.discriminatedUnion('status', [
  foundLinkSchema,
  z.object({ status: z.literal('takenByAnother') }).strict(),
  z.object({ status: z.literal('expired') }).strict(),
])

// approved also when this account did that before. otherAccount: the visitor's session isn't the account they were shown
export const approvedDesktopLinkSchema = z
  .object({ outcome: z.enum(['approved', 'otherAccount', 'takenByAnother', 'expired']) })
  .strict()

// alreadyApproved: by this account, and the app has its token
export const deniedDesktopLinkSchema = z
  .object({ outcome: z.enum(['denied', 'alreadyApproved', 'takenByAnother', 'expired']) })
  .strict()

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
