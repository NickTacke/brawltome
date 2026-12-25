import '@tanstack/react-start/server-only'
import type { AccountPinnedPlayersContract } from '@brawltome/contracts'
import {
  accountApiSchema,
  accountPinnedPlayersSchema,
  accountSignOutSchema,
  createdApiKeySchema,
} from '@brawltome/contracts'
import type { ApiKeyWriteAnswer, PinWriteAnswer, SignOutAnswer } from '../components/account/account-model'
import { ApiAnswerError, writeApi } from './api'
import type { VisitorSession } from './session-cookie'
import type { SessionHeaders } from './session-headers'
import { sessionHeaders } from './session-headers'
import { logFailure, siteTelemetry } from './telemetry'

export type AccountWriteRequest = {
  session: Pick<VisitorSession, 'token' | 'drop'>
  isSameOrigin: boolean
}

// a failure for the visitor to retry, unless the session ended elsewhere or ran out
function failedWrite(event: string, error: unknown): { kind: 'signedOut' } | { kind: 'failed' } {
  if (error instanceof ApiAnswerError && error.status === 401) {
    return { kind: 'signedOut' }
  }

  logFailure(event, error)

  return { kind: 'failed' }
}

// with the session cookie a write from another site would act as the visitor, so it never reaches the api
function refusesRequest(request: AccountWriteRequest, description: string): boolean {
  if (request.isSameOrigin) {
    return false
  }

  siteTelemetry.logger.error('site.account.write_refused', undefined, { action: description })

  return true
}

type VisitorWrite = {
  request: AccountWriteRequest
  // what a refusal is logged as
  description: string
  failureEvent: string
}

// a write with the visitor's session, which only a page of this site can ask for
export async function writeForVisitor<Answer>(
  { request, description, failureEvent }: VisitorWrite,
  write: (options: SessionHeaders) => Promise<Answer>,
): Promise<Answer | { kind: 'signedOut' } | { kind: 'failed' }> {
  if (refusesRequest(request, description)) {
    return { kind: 'failed' }
  }

  if (!request.session.token) {
    return { kind: 'signedOut' }
  }

  try {
    return await write(sessionHeaders(request.session.token))
  } catch (error) {
    return failedWrite(failureEvent, error)
  }
}

type PinWrite = (options: SessionHeaders) => Promise<AccountPinnedPlayersContract>

function writePins(request: AccountWriteRequest, description: string, write: PinWrite): Promise<PinWriteAnswer> {
  const failureEvent = 'site.account.pins_write_failed'

  return writeForVisitor({ request, description, failureEvent }, async (options) => {
    const pins = await write(options)

    return { kind: 'saved', pinOrder: pins.map(({ brawlhallaId }) => brawlhallaId) }
  })
}

// the api refuses a pin past the limit, which reads as failed here; the button already knows the count
export function pinForVisitor(brawlhallaId: number, request: AccountWriteRequest): Promise<PinWriteAnswer> {
  const description = `pin player ${brawlhallaId}`
  const body = { brawlhallaId }

  return writePins(request, description, (options) =>
    writeApi('POST', '/account/pinned-players', body, accountPinnedPlayersSchema, description, options),
  )
}

export function unpinForVisitor(brawlhallaId: number, request: AccountWriteRequest): Promise<PinWriteAnswer> {
  const description = `unpin player ${brawlhallaId}`
  const path = `/account/pinned-players/${brawlhallaId}`

  return writePins(request, description, (options) =>
    writeApi('DELETE', path, undefined, accountPinnedPlayersSchema, description, options),
  )
}

export function reorderPinsForVisitor(brawlhallaIds: number[], request: AccountWriteRequest): Promise<PinWriteAnswer> {
  const description = 'reorder pinned players'
  const body = { brawlhallaIds }

  return writePins(request, description, (options) =>
    writeApi('PUT', '/account/pinned-players', body, accountPinnedPlayersSchema, description, options),
  )
}

const keyFailureEvent = 'site.account.api_key_write_failed'

export function createApiKeyForVisitor(name: string, request: AccountWriteRequest): Promise<ApiKeyWriteAnswer> {
  const description = 'create api key'

  return writeForVisitor({ request, description, failureEvent: keyFailureEvent }, async (options) => {
    const body = { name }
    const created = await writeApi('POST', '/account/api/keys', body, createdApiKeySchema, description, options)

    return { kind: 'created', ...created }
  })
}

export function deleteApiKeyForVisitor(id: string, request: AccountWriteRequest): Promise<ApiKeyWriteAnswer> {
  const description = `delete api key ${id}`

  return writeForVisitor({ request, description, failureEvent: keyFailureEvent }, async (options) => {
    const path = `/account/api/keys/${id}`

    return { kind: 'deleted', api: await writeApi('DELETE', path, undefined, accountApiSchema, description, options) }
  })
}

// the cookie is cleared only after the api ends the session
export async function signOutVisitor(request: AccountWriteRequest): Promise<SignOutAnswer> {
  const description = 'sign out'

  if (refusesRequest(request, description)) {
    return { kind: 'failed' }
  }

  if (!request.session.token) {
    return { kind: 'signedOut' }
  }

  try {
    const options = sessionHeaders(request.session.token)

    await writeApi('POST', '/account/sign-out', {}, accountSignOutSchema, description, options)
  } catch (error) {
    logFailure('site.account.sign_out_failed', error)

    return { kind: 'failed' }
  }

  request.session.drop()

  return { kind: 'signedOut' }
}
