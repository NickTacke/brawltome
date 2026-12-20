import type { BoardRegion } from './home-filters'
import { defaultRegion, parseRegion } from './home-filters'

export const regionCookieName = 'home_region'

const oneYearSeconds = 60 * 60 * 24 * 365

export function pickRegion(requested: BoardRegion | undefined, cookieValue: string | undefined): BoardRegion {
  if (requested) {
    return requested
  }

  return parseRegion(cookieValue) ?? defaultRegion
}

export function regionCookieText(region: BoardRegion): string {
  return `${regionCookieName}=${region}; max-age=${oneYearSeconds}; path=/; samesite=lax`
}

export function rememberRegion(region: BoardRegion) {
  document.cookie = regionCookieText(region)
}
