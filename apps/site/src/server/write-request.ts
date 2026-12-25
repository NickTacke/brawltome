import '@tanstack/react-start/server-only'
import { getRequestHeader } from '@tanstack/react-start/server'
import type { AccountWriteRequest } from './account-writes'
import { isSameOriginRequest } from './same-origin'
import { currentSession } from './session-cookie'

// whether a page of this site sent the current request
export function isFromThisSite(): boolean {
  return isSameOriginRequest({
    fetchSite: getRequestHeader('sec-fetch-site'),
    origin: getRequestHeader('origin'),
    host: getRequestHeader('host'),
  })
}

export function currentWriteRequest(): AccountWriteRequest {
  return { session: currentSession(), isSameOrigin: isFromThisSite() }
}
