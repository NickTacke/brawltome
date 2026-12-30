import type { DesktopSignIn, LinkPoll } from '@brawltome/desktop-sign-in'
import { parseUserCode } from '@brawltome/desktop-sign-in'

type Secret = Extract<LinkPoll, { status: 'approved' }>['token']

const accountId = '2f1b5ca7-0c73-4ac8-93ea-a22a663cb295'

export const deviceSecret = 's'.repeat(43) as Secret
export const desktopToken = 't'.repeat(43) as Secret

export const ada = {
  id: accountId,
  displayName: 'Ada',
  avatarUrl: null,
  createdAt: new Date('2026-12-30T10:00:00.000Z'),
}

// one link, whose poll answers what a test says, and one token that works until it is signed out
export function fakeDesktopSignIn(poll: LinkPoll = { status: 'waiting' }) {
  const deviceNames: string[] = []
  const signedOut: string[] = []
  const userCode = parseUserCode('ABCD-2345')

  if (!userCode) {
    throw new Error('the fake link needs a user code')
  }

  const desktopSignIn: DesktopSignIn = {
    startLink: async ({ deviceName }) => {
      deviceNames.push(deviceName)

      return { deviceSecret, userCode }
    },
    pollLink: async () => poll,
    authenticate: async (token) =>
      token === desktopToken && signedOut.length === 0
        ? { status: 'signedIn', account: ada, tokenId: 'token-1' }
        : { status: 'signedOut' },
    signOut: async ({ tokenId }) => {
      signedOut.push(tokenId)

      return true
    },
  }

  return { desktopSignIn, deviceNames, signedOut }
}

// for tests of the other desktop routes, which never sign in
export const idleSignIn = {
  desktopSignIn: fakeDesktopSignIn().desktopSignIn,
  siteOrigin: 'https://brawltome.app',
  canUpload: () => false,
  replays: null,
  linkLimiter: { allow: () => true },
  tokenLimiter: { allow: () => true },
  tokenAddressLimiter: { allow: () => true },
}
