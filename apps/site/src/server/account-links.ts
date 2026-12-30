// the page a visitor signs in from, which the api sends them back to. it knows these by name
export type SignInPage = 'account' | 'matches'

export type AccountLinks = {
  signIn: string
  verifySteam: string
}

function readApiOrigin(publicApiUrl: string | undefined): string {
  const failure = 'account links: PUBLIC_API_URL must be the http origin of the public api'

  if (!publicApiUrl) {
    throw new Error(failure)
  }

  let url: URL

  try {
    url = new URL(publicApiUrl)
  } catch {
    throw new Error(failure)
  }

  const isHttp = url.protocol === 'http:' || url.protocol === 'https:'
  const hasExtras = url.username || url.password || url.pathname !== '/' || url.search || url.hash

  if (!isHttp || hasExtras) {
    throw new Error(failure)
  }

  return url.origin
}

// back to the approve page with its code, which the api checks before it sends anyone there
export function desktopLinkSignIn(publicApiUrl: string | undefined, code: string): string {
  const query = new URLSearchParams({ from: 'desktop-link', code })

  return `${readApiOrigin(publicApiUrl)}/auth/discord/login?${query}`
}

// plain links: the api runs sign-in and steam verification and sets the cookies itself
export function accountLinks(publicApiUrl: string | undefined, from: SignInPage): AccountLinks {
  const apiOrigin = readApiOrigin(publicApiUrl)

  return {
    signIn: `${apiOrigin}/auth/discord/login?from=${from}`,
    verifySteam: `${apiOrigin}/auth/steam/link`,
  }
}
