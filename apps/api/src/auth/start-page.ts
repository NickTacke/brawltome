import { randomBytes } from 'node:crypto'

// the site's pages with a sign-in link, by the name a link gives in `from`. a list and never an address, so a sign-in
// link can't send anyone to another site
const startPages: ReadonlyMap<string, string> = new Map([
  ['account', '/account'],
  ['matches', '/matches'],
])

export function startPathOf(from: string | undefined): string | null {
  return startPages.get(from ?? '') ?? null
}

// discord hands the state back as it was, so it can carry where the visitor started
export function createSignInState(from: string | undefined): string {
  const secret = randomBytes(32).toString('base64url')

  return from && startPages.has(from) ? `${secret}.${from}` : secret
}

export function startPathOfState(state: string): string | null {
  return startPathOf(state.split('.')[1])
}
