import { ORPCError, os } from '@orpc/server'

export type RequestContext = {
  isInternalCaller: boolean
  // the raw session token of the visitor an internal caller acts for, so accounts can check it; never set for others
  visitorSessionToken?: string
  // the raw key a replay-api client sends as a bearer token, so replay-api can check it
  apiKey?: string
  // the caller's Accept-Encoding, for a procedure that answers with an encoded body; absent when they sent none
  acceptEncoding?: string
}

export const internalSecuritySchemeName = 'internalSecret'

/** The name the API's OpenAPI document gives the bearer key of replay-api clients. */
export const apiKeySecuritySchemeName = 'apiKey'

const baseProcedure = os.$context<RequestContext>()

export const publicProcedure = baseProcedure

export const internalProcedure = baseProcedure
  .$route({
    spec: (operation) => ({ ...operation, security: [{ [internalSecuritySchemeName]: [] }] }),
  })
  .use(({ context, next }) => {
    if (!context.isInternalCaller) {
      throw new ORPCError('FORBIDDEN')
    }

    return next()
  })
