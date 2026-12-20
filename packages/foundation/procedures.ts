import { ORPCError, os } from '@orpc/server'

export type RequestContext = {
  isInternalCaller: boolean
  // the raw session token of the visitor an internal caller acts for, so accounts can check it; never set for others
  visitorSessionToken?: string
}

export const internalSecuritySchemeName = 'internalSecret'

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
