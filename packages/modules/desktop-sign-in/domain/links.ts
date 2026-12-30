import type { Account } from '@brawltome/accounts'
import type { Secret } from './secrets'
import type { UserCode } from './user-codes'

export const LINK_LIFETIME_SECONDS = 10 * 60

// how long the app has left to fetch its token, at the least
export const APPROVAL_LIFETIME_SECONDS = 2 * 60

// claimed: the app has its token
export type LinkStatus = 'waiting' | 'approved' | 'denied' | 'claimed'

export type StartedLink = { deviceSecret: Secret; userCode: UserCode }

export type LinkPoll =
  | { status: 'waiting' }
  // answered once, since the token is never stored
  | { status: 'approved'; token: Secret; account: Account }
  | { status: 'denied' }
  // also for a link that was never made and one whose token was handed out
  | { status: 'expired' }

export type LinkView =
  | { status: LinkStatus; userCode: UserCode; deviceName: string; expiresAt: Date }
  // another account approved it, so the app is signed in to that one
  | { status: 'takenByAnother' }
  | { status: 'expired' }

export type LinkDecision = { userCode: UserCode; accountId: string }

export type ApproveOutcome = 'approved' | 'takenByAnother' | 'expired'
// alreadyApproved: by the same account, and the app has its token
export type DenyOutcome = 'denied' | 'alreadyApproved' | 'takenByAnother' | 'expired'
