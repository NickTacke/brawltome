import type { SiteVisitDependencies } from '@brawltome/analytics'
import { recordSiteEvent, recordSiteVisit } from '@brawltome/analytics'
import { siteEventInputSchema, siteVisitInputSchema, siteVisitResponseSchema } from '@brawltome/contracts'
import { internalApiProcedure } from './context'

// keyed per day by the address the api trusts for the visitor
export function createSiteVisitProcedures(dependencies: SiteVisitDependencies) {
  const page = internalApiProcedure
    .route({
      method: 'POST',
      path: '/visits',
      operationId: 'visits.page',
      summary: 'Count a page view of the site',
      tags: ['visits'],
    })
    .input(siteVisitInputSchema)
    .output(siteVisitResponseSchema)
    .handler(({ context, input }) => {
      const { telemetry, clientIp, userAgent, isBot } = context

      return recordSiteVisit(dependencies, { telemetry, clientIp, userAgent, isBot }, input)
    })

  const event = internalApiProcedure
    .route({
      method: 'POST',
      path: '/visits/events',
      operationId: 'visits.event',
      summary: 'Count something a visitor did on the site',
      tags: ['visits'],
    })
    .input(siteEventInputSchema)
    .output(siteVisitResponseSchema)
    .handler(({ context, input }) => {
      const { telemetry, clientIp, userAgent, isBot } = context

      return recordSiteEvent(dependencies, { telemetry, clientIp, userAgent, isBot }, input)
    })

  return { page, event }
}
