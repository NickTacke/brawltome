import '@tanstack/react-start/server-only'
import { getCookie, getRequestHeader, getRequestIP, setCookie } from '@tanstack/react-start/server'
import type { Visitor } from './visitor-headers'
import { visitorHeaders } from './visitor-headers'

// the old site's cookie name, so a visitor who passed its challenge stays trusted
const refreshTrustCookie = 'brawltome_refresh_trust'
// as long as the api's token is valid
const refreshTrustMaxAgeSeconds = 24 * 60 * 60

export function currentVisitor(): Visitor {
  const headers = visitorHeaders({
    realIp: getRequestHeader('x-real-ip'),
    cloudflareIp: getRequestHeader('cf-connecting-ip'),
    peerIp: getRequestIP(),
    userAgent: getRequestHeader('user-agent'),
  })

  const keepRefreshTrust = (token: string) =>
    setCookie(refreshTrustCookie, token, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: refreshTrustMaxAgeSeconds,
    })

  return { headers, refreshTrust: getCookie(refreshTrustCookie), keepRefreshTrust }
}
