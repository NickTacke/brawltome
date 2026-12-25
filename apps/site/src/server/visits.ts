import { siteEventInputSchema, siteVisitInputSchema } from '@brawltome/contracts'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'
import { recordSiteEvent, recordVisit } from './record-visit'
import type { VisitSignals } from './visit-signals'
import { currentVisitor } from './visitor'
import { isFromThisSite } from './write-request'

function currentVisitSignals(): VisitSignals {
  return {
    isSameOrigin: isFromThisSite(),
    userAgent: getRequestHeader('user-agent'),
    acceptLanguage: getRequestHeader('accept-language'),
    doNotTrack: getRequestHeader('dnt'),
    globalPrivacyControl: getRequestHeader('sec-gpc'),
  }
}

// a post that only a page on screen sends, so prefetches, links a crawler follows and the server render never count
export const countPageView = createServerFn({ method: 'POST' })
  .validator(siteVisitInputSchema)
  .handler(({ data }) => recordVisit(data, { signals: currentVisitSignals(), visitor: currentVisitor() }))

// what a visitor did on a page, like a search, sent by that page under the same rules as its page view
export const countSiteEvent = createServerFn({ method: 'POST' })
  .validator(siteEventInputSchema)
  .handler(({ data }) => recordSiteEvent(data, { signals: currentVisitSignals(), visitor: currentVisitor() }))
