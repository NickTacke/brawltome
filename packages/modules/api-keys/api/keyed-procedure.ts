import { apiKeySecuritySchemeName, publicProcedure } from '@brawltome/foundation'
import type { ORPCErrorConstructorMap } from '@orpc/server'
import { z } from 'zod'
import { authenticateKey } from '../db/authentication'
import type { ApiClient } from '../domain/clients'
import { KeyRevokedError } from '../domain/clients'
import type { InputRules } from './invalid-request'
import { invalidRequestMessage } from './invalid-request'
import type { ApiKeysRuntime } from './runtime'

// for a procedure that names its own spec, which replaces the one below
export const keySecurity = [{ [apiKeySecuritySchemeName]: [] }]

const retryAfter = z.object({ retryAfterSeconds: z.number().int().positive() })

const wrongKeyMessage = "This key isn't known; check that it was copied whole"
const wrongSecretMessage = 'The secret in x-internal-secret is wrong'

const keyErrors = {
  UNAUTHORIZED: { status: 401, message: 'Send your key in the header Authorization: Bearer <key>' },
  KEY_REVOKED: { status: 401, message: 'This key was revoked' },
  RATE_LIMITED: { status: 429, message: 'Too many requests; try again later', data: retryAfter },
}

const invalidRequest = { status: 400, message: 'The message names the field and what it takes' }

type KeyErrors = ORPCErrorConstructorMap<typeof keyErrors>

const keyedRoute = publicProcedure
  .$route({ spec: (operation) => ({ ...operation, security: keySecurity }) })
  .errors(keyErrors)

// the client a request's key belongs to, with the request counted against its budget, reads included
async function admitKey(
  { database, apiKeys }: ApiKeysRuntime,
  apiKey: string | undefined,
  errors: KeyErrors,
): Promise<ApiClient> {
  const authentication = await authenticateKey(database.sql, apiKey)

  if (authentication.status === 'revoked') {
    throw errors.KEY_REVOKED()
  }

  if (authentication.status === 'unknown') {
    throw apiKey ? errors.UNAUTHORIZED({ message: wrongKeyMessage }) : errors.UNAUTHORIZED()
  }

  const { id, requestLimitPerWindow } = authentication.client
  const admission = await apiKeys.admitClient({ clientId: id, requestLimitPerWindow })

  if (admission.outcome === 'rate-limited') {
    throw errors.RATE_LIMITED({ data: { retryAfterSeconds: admission.retryAfterSeconds } })
  }

  return authentication.client
}

// for a public endpoint that is about the client itself, such as the files it sent
export function createKeyedProcedure(runtime: ApiKeysRuntime) {
  return keyedRoute.use(async ({ context, next, errors }) => {
    const apiClient = await admitKey(runtime, context.apiKey, errors)

    try {
      return await next({ context: { apiClient } })
    } catch (error) {
      throw error instanceof KeyRevokedError ? errors.KEY_REVOKED() : error
    }
  })
}

// for a public endpoint our own site and bot call too. they send the internal secret, need no key and aren't counted.
// a wrong input is answered with the rule of its field
export function createKeyedOrInternalProcedure(runtime: ApiKeysRuntime, inputRules: InputRules) {
  const admitted = keyedRoute.use(async ({ context, next, errors }) => {
    if (context.hasWrongInternalSecret) {
      throw errors.UNAUTHORIZED({ message: wrongSecretMessage })
    }

    if (!context.isInternalCaller) {
      await admitKey(runtime, context.apiKey, errors)
    }

    return next()
  })

  // oRPC checks the input after the middlewares ahead of .input(), so its refusal comes after the key and passes here
  return admitted.errors({ INVALID_REQUEST: invalidRequest }).use(async ({ next, errors }) => {
    try {
      return await next()
    } catch (error) {
      const message = invalidRequestMessage(error, inputRules)

      throw message === null ? error : errors.INVALID_REQUEST({ message })
    }
  })
}
