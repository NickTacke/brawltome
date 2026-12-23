import { apiKeySecuritySchemeName, publicProcedure } from '@brawltome/foundation'
import { z } from 'zod'
import { authenticateKey } from '../db/authentication'
import { KeyRevokedError } from '../domain/clients'
import type { ApiKeysRuntime } from './runtime'

// for a procedure that names its own spec, which replaces the one below
export const keySecurity = [{ [apiKeySecuritySchemeName]: [] }]

const retryAfter = z.object({ retryAfterSeconds: z.number().int().positive() })

const wrongKeyMessage = "This key isn't known; check that it was copied whole"

const keyErrors = {
  UNAUTHORIZED: { status: 401, message: 'Send your key in the header Authorization: Bearer <key>' },
  KEY_REVOKED: { status: 401, message: 'This key was revoked' },
  RATE_LIMITED: { status: 429, message: 'Too many requests; try again later', data: retryAfter },
}

// what every public endpoint that takes a key is built on. each request counts against its client's budget, reads
// included
export function createKeyedProcedure({ database, apiKeys }: ApiKeysRuntime) {
  return publicProcedure
    .$route({ spec: (operation) => ({ ...operation, security: keySecurity }) })
    .errors(keyErrors)
    .use(async ({ context, next, errors }) => {
      const authentication = await authenticateKey(database.sql, context.apiKey)

      if (authentication.status === 'revoked') {
        throw errors.KEY_REVOKED()
      }

      if (authentication.status === 'unknown') {
        throw context.apiKey ? errors.UNAUTHORIZED({ message: wrongKeyMessage }) : errors.UNAUTHORIZED()
      }

      const { id, requestLimitPerWindow } = authentication.client
      const admission = await apiKeys.admitClient({ clientId: id, requestLimitPerWindow })

      if (admission.outcome === 'rate-limited') {
        throw errors.RATE_LIMITED({ data: { retryAfterSeconds: admission.retryAfterSeconds } })
      }

      try {
        return await next({ context: { apiClient: authentication.client } })
      } catch (error) {
        throw error instanceof KeyRevokedError ? errors.KEY_REVOKED() : error
      }
    })
}
