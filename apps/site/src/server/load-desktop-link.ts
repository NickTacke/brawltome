import '@tanstack/react-start/server-only'
import type { DesktopLinkViewContract } from '@brawltome/contracts'
import { accountSessionSchema, desktopLinkViewSchema } from '@brawltome/contracts'
import type { SignedInAccount } from '../components/account/account-model'
import type { DesktopLinkPage } from '../components/desktop-link/desktop-link-model'
import { desktopLinkSignIn } from './account-links'
import { readApi } from './api'
import type { AccountSession } from './load-account'
import { sessionHeaders } from './session-headers'
import { logFailure } from './telemetry'

function toPage(link: DesktopLinkViewContract, account: SignedInAccount): DesktopLinkPage {
  switch (link.status) {
    case 'waiting':
      return { kind: 'waiting', question: { code: link.userCode, deviceName: link.deviceName, account } }
    case 'approved':
    case 'claimed':
      return { kind: 'approved' }
    case 'denied':
    case 'expired':
      return { kind: link.status }
  }
}

async function readPage(code: string, session: AccountSession): Promise<DesktopLinkPage> {
  const signedOut: DesktopLinkPage = {
    kind: 'signedOut',
    signInUrl: desktopLinkSignIn(process.env.PUBLIC_API_URL, code),
  }

  if (!session.token) {
    return signedOut
  }

  const options = sessionHeaders(session.token)
  const current = await readApi('/account', accountSessionSchema, 'load account', options)

  if (current.status === 'anonymous') {
    return signedOut
  }

  session.keepUntil(new Date(current.sessionExpiresAt))

  const path = `/account/desktop-link?code=${encodeURIComponent(code)}`
  const link = await readApi(path, desktopLinkViewSchema, 'load desktop link', options)
  const { displayName, avatarUrl } = current.account

  return toPage(link, { displayName, avatarUrl })
}

// null for an address without a code, which nobody has to sign in for
export async function loadDesktopLink(code: string | null, session: AccountSession): Promise<DesktopLinkPage> {
  if (code === null) {
    return { kind: 'expired' }
  }

  try {
    return await readPage(code, session)
  } catch (error) {
    logFailure('site.desktop_link.load_failed', error)

    // thrown messages reach the page's html, so the detail only goes to the server log
    throw new Error('load desktop link: the link could not be read')
  }
}
