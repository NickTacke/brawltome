import { randomBytes } from 'node:crypto'
import { parseUserCode } from '@brawltome/desktop-sign-in'
import { linkPagePath } from '../desktop/link-page'

// the site's pages with a sign-in link, by the name a link gives in `from`. a list and never an address, so a sign-in
// link can't send anyone to another site
const startPages: ReadonlyMap<string, string> = new Map([
  ['account', '/account'],
  ['matches', '/matches'],
])

// the page that signs the windows app in, which needs its code back
const desktopLinkPage = 'desktop-link'

export type SignInStart = {
  from: string | undefined
  // only read for desktop-link
  code?: string | undefined
}

export function startPathOf({ from, code }: SignInStart): string | null {
  if (from === desktopLinkPage) {
    const userCode = parseUserCode(code)

    return userCode ? linkPagePath(userCode) : null
  }

  return startPages.get(from ?? '') ?? null
}

// discord hands the state back as it was, so it can carry where the visitor started
export function createSignInState({ from, code }: SignInStart): string {
  const secret = randomBytes(32).toString('base64url')

  if (from === desktopLinkPage) {
    const userCode = parseUserCode(code)

    return userCode ? `${secret}.${from}.${userCode}` : secret
  }

  return from && startPages.has(from) ? `${secret}.${from}` : secret
}

export function startPathOfState(state: string): string | null {
  const [, from, code] = state.split('.')

  return startPathOf({ from, code })
}
