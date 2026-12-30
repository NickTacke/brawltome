import type { SignedInAccount } from '../account/account-model'

export type LinkQuestion = { code: string; deviceName: string; account: SignedInAccount }

// approved also when another tab was faster, or the app has its token already
export type LinkResult = 'approved' | 'denied' | 'expired'

export type DesktopLinkPage =
  | { kind: 'signedOut'; signInUrl: string }
  | { kind: 'waiting'; question: LinkQuestion }
  | { kind: LinkResult }

export type LinkAnswer = { kind: LinkResult } | { kind: 'signedOut' } | { kind: 'failed' }
