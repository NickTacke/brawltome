import type { Account } from '@brawltome/accounts'

// a token nobody used for this long stops working
export const TOKEN_IDLE_DAYS = 90

export type TokenAuthentication = { status: 'signedOut' } | { status: 'signedIn'; account: Account; tokenId: string }

export type SignedInPc = { tokenId: string; deviceName: string; createdAt: Date; lastUsedAt: Date }
