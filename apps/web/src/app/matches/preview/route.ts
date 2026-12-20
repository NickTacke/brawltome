import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import {
  matchesPreviewCookieName,
  matchesPreviewCookieValue,
  matchesPreviewInviteAuthorized,
} from '@/lib/matches-preview'

export function GET(request: NextRequest) {
  const url = request.nextUrl
  const response = new NextResponse(null, { headers: { location: '/matches' }, status: 307 })

  response.headers.set('cache-control', 'no-store')
  if (!matchesPreviewInviteAuthorized(url.searchParams.get('token'))) {
    return response
  }

  const cookie = matchesPreviewCookieValue()

  if (!cookie) {
    return response
  }

  response.cookies.set(matchesPreviewCookieName, cookie, {
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 30,
    path: '/matches',
    sameSite: 'strict',
    secure: true,
  })

  return response
}
